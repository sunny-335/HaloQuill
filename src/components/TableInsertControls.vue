<template>
  <!-- 固定在表格右侧中点与下方中点，不再跟随鼠标移动，避免和表格下方的段落抢点击 -->
  <div
    v-if="visible"
    ref="root"
    class="fixed z-30 hidden select-none md:block"
    :style="{ left: `${rowLeft}px`, top: `${rowTop}px` }"
    contenteditable="false"
    @mouseenter="hovering = true"
    @mouseleave="onButtonLeave"
  >
    <button
      type="button"
      class="table-add"
      aria-label="在表格末尾添加一行"
      title="添加一行"
      @mousedown.prevent
      @click="apply('row')"
    >
      <Plus :size="14" stroke-width="2.2" />
    </button>
  </div>
  <div
    v-if="visible"
    class="fixed z-30 hidden select-none md:block"
    :style="{ left: `${colLeft}px`, top: `${colTop}px` }"
    contenteditable="false"
    @mouseenter="hovering = true"
    @mouseleave="onButtonLeave"
  >
    <button
      type="button"
      class="table-add"
      aria-label="在表格末尾添加一列"
      title="添加一列"
      @mousedown.prevent
      @click="apply('column')"
    >
      <Plus :size="14" stroke-width="2.2" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { TableMap } from '@tiptap/pm/tables'
import { Plus } from 'lucide-vue-next'
import { locateTable } from '../editor/tableSelection'

const props = defineProps<{ editor: Editor }>()

const root = ref<HTMLElement | null>(null)
const visible = ref(false)
const hovering = ref(false)
const rowLeft = ref(0)
const rowTop = ref(0)
const colLeft = ref(0)
const colTop = ref(0)

let activeTable: HTMLElement | null = null
let frame = 0
let pending: MouseEvent | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null
/** 按钮直径（含边框）：让按钮正好压在表格边框上，而不是在表格下方多出一行。 */
const BUTTON = 24

function scheduleHide(): void {
  if (hideTimer) return
  hideTimer = setTimeout(() => {
    hideTimer = null
    if (!hovering.value) visible.value = false
  }, 220)
}

function clearHideTimer(): void {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

function hideNow(): void {
  clearHideTimer()
  visible.value = false
  activeTable = null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/** 把两个按钮固定在表格右边缘中点与下边缘中点（按钮一半压在边框上）。 */
function place(table: HTMLElement): void {
  const rect = table.getBoundingClientRect()
  if (!rect.width || !rect.height) {
    visible.value = false
    return
  }
  const viewportWidth = window.innerWidth
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight
  // 表格滚动出可视区域后不再显示，避免按钮停在空中。
  if (rect.bottom < 0 || rect.top > viewportHeight || rect.right < 0 || rect.left > viewportWidth) {
    visible.value = false
    return
  }
  activeTable = table
  clearHideTimer()
  rowLeft.value = Math.round(clamp(rect.left + rect.width / 2 - BUTTON / 2, 8, viewportWidth - BUTTON - 8))
  rowTop.value = Math.round(rect.bottom - BUTTON / 2)
  colLeft.value = Math.round(clamp(rect.right - BUTTON / 2, 8, viewportWidth - BUTTON - 8))
  colTop.value = Math.round(clamp(rect.top + rect.height / 2 - BUTTON / 2, 8, viewportHeight - BUTTON - 8))
  visible.value = true
}

/** 鼠标在表格内（或正好压在按钮上）时显示按钮。 */
function evaluate(event: MouseEvent): void {
  if (root.value?.contains(event.target as Node)) return
  const target = event.target as HTMLElement | null
  const table = target?.closest('table') as HTMLElement | null
  if (table) {
    place(table)
    return
  }
  scheduleHide()
}

function onButtonLeave(): void {
  hovering.value = false
  scheduleHide()
}

function onMouseMove(event: MouseEvent): void {
  // 指针直接位于两个按钮上时保持显示。
  if ((event.target as HTMLElement | null)?.closest('.table-add')) {
    hovering.value = true
    return
  }
  pending = event
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const current = pending
    pending = null
    if (current) evaluate(current)
  })
}

/** 滚动 / 窗口尺寸变化时重新贴在表格边缘，按钮不会「停」在旧位置。 */
function reposition(): void {
  if (!visible.value) return
  if (activeTable?.isConnected) place(activeTable)
  else hideNow()
}

interface ResolvedTable {
  /** 表格节点在文档中的起始位置（table 开始标签之前）。 */
  pos: number
  /** 表格内容起点（第一个 row 之前）。 */
  start: number
  node: ProseMirrorNode
}

/**
 * 从 DOM 表格反查 ProseMirror 中的表格节点。
 * posAtDOM(table, 0) 在不同浏览器/节点视图下可能返回表格前，也可能返回表格内容起点，
 * 两种都要兼容，否则点击 + 会静默失败。
 */
function resolveTable(table: HTMLElement): ResolvedTable | null {
  const view = props.editor.view
  const fromPosition = (position: number): ResolvedTable | null => {
    const $position = view.state.doc.resolve(position)
    for (let depth = $position.depth; depth > 0; depth -= 1) {
      const node = $position.node(depth)
      if (node.type.name === 'table') {
        return { pos: $position.before(depth), start: $position.start(depth), node }
      }
    }
    const node = view.state.doc.nodeAt(position)
    return node?.type.name === 'table' ? { pos: position, start: position + 1, node } : null
  }
  try {
    const resolved = fromPosition(view.posAtDOM(table, 0))
    if (resolved) return resolved
  } catch {
    // 忽略，继续用坐标兜底。
  }
  // 兜底：取表格左上角内部一点的文档位置，再从祖先节点中找表格。
  const rect = table.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  const coords = view.posAtCoords({
    left: rect.left + Math.min(24, rect.width / 2),
    top: rect.top + Math.min(24, rect.height / 2),
  })
  const resolved = coords ? fromPosition(coords.pos) : null
  if (resolved) return resolved
  // 最后兜底：光标当前就在表格里时，直接使用光标所在的表格。
  const location = locateTable(props.editor.state.selection.$from)
  return location
    ? { pos: location.tableStart - 1, start: location.tableStart, node: location.table }
    : null
}

function apply(mode: 'row' | 'column'): void {
  const table = activeTable
  if (!table) return
  hideNow()
  const resolved = resolveTable(table)
  if (!resolved) return
  const map = TableMap.get(resolved.node)
  if (!map.width || !map.height) return
  // 取最后一行的第一个单元格 / 最后一列的首个单元格，再执行追加。
  const row = mode === 'row' ? map.height - 1 : 0
  const col = mode === 'row' ? 0 : map.width - 1
  const cellPos = resolved.start + map.positionAt(row, col, resolved.node)
  // cellPos 指向单元格开始标签；+1 进入单元格内部，+2 落在第一段文字中。
  const textPos = cellPos + 2
  if (textPos > props.editor.state.doc.content.size) return
  const chain = props.editor.chain().focus().setTextSelection(textPos)
  if (mode === 'column') chain.addColumnAfter().run()
  else chain.addRowAfter().run()
}

onMounted(() => {
  document.addEventListener('mousemove', onMouseMove)
  document.addEventListener('scroll', reposition, { capture: true, passive: true })
  window.addEventListener('resize', reposition)
  props.editor.on('update', hideNow)
})

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame)
  if (hideTimer) clearTimeout(hideTimer)
  document.removeEventListener('mousemove', onMouseMove)
  document.removeEventListener('scroll', reposition, { capture: true })
  window.removeEventListener('resize', reposition)
  props.editor.off('update', hideNow)
})
</script>

<style scoped>
.table-add {
  @apply flex h-6 w-6 items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-500 shadow-sm transition hover:border-zinc-900 hover:bg-zinc-900 hover:text-white;
}
</style>
