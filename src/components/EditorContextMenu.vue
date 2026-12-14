<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="menu"
      class="context-menu"
      :style="{ left: `${left}px`, top: `${top}px` }"
      role="menu"
      @mousedown.prevent
      @contextmenu.prevent
    >
      <template v-if="inTable">
        <p class="menu-section">选中</p>
        <div class="grid grid-cols-2 gap-0.5">
          <button type="button" class="menu-item" @click="run(selectCell)"><SquareDashedMousePointer :size="14" /> 单元格</button>
          <button type="button" class="menu-item" @click="run(selectRow)"><Rows3 :size="14" /> 整行</button>
          <button type="button" class="menu-item" @click="run(selectColumn)"><Columns3 :size="14" /> 整列</button>
          <button type="button" class="menu-item" @click="run(selectTable)"><Table2 :size="14" /> 整个表格</button>
        </div>

        <p class="menu-section">插入</p>
        <div class="grid grid-cols-2 gap-0.5">
          <button type="button" class="menu-item" @click="run(() => command('addRowBefore'))"><ArrowUpToLine :size="14" /> 上方行</button>
          <button type="button" class="menu-item" @click="run(() => command('addRowAfter'))"><ArrowDownToLine :size="14" /> 下方行</button>
          <button type="button" class="menu-item" @click="run(() => command('addColumnBefore'))"><ArrowLeftToLine :size="14" /> 左侧列</button>
          <button type="button" class="menu-item" @click="run(() => command('addColumnAfter'))"><ArrowRightToLine :size="14" /> 右侧列</button>
        </div>

        <div class="menu-divider" />
        <div class="grid grid-cols-2 gap-0.5">
          <button type="button" class="menu-item" :disabled="!canMerge" @click="run(() => command('mergeCells'))"><Merge :size="14" /> 合并单元格</button>
          <button type="button" class="menu-item" :disabled="!canSplit" @click="run(() => command('splitCell'))"><Split :size="14" /> 拆分单元格</button>
        </div>
        <button type="button" class="menu-item !justify-start" @click="run(() => command('toggleHeaderRow'))"><ListChecks :size="14" /> 切换表头行</button>

        <div class="menu-divider" />
        <button type="button" class="menu-item !justify-start text-red-500 hover:!bg-red-50" @click="run(() => command('deleteRow'))"><Trash2 :size="14" /> 删除当前行</button>
        <button type="button" class="menu-item !justify-start text-red-500 hover:!bg-red-50" @click="run(() => command('deleteColumn'))"><Trash2 :size="14" /> 删除当前列</button>
        <button type="button" class="menu-item !justify-start text-red-500 hover:!bg-red-50" @click="run(() => command('deleteTable'))"><Trash2 :size="14" /> 删除表格</button>
      </template>

      <template v-else>
        <div class="grid grid-cols-3 gap-0.5">
          <button type="button" class="menu-item !justify-center" @click="run(cutSelection)"><Scissors :size="14" /> 剪切</button>
          <button type="button" class="menu-item !justify-center" @click="run(copySelection)"><Copy :size="14" /> 复制</button>
          <button type="button" class="menu-item !justify-center" @click="run(pasteSelection)"><ClipboardPaste :size="14" /> 粘贴</button>
        </div>
        <div class="menu-divider" />
        <button type="button" class="menu-item !justify-start" @click="run(selectAll)">全选</button>
        <button type="button" class="menu-item !justify-start" @click="run(() => emit('link'))"><Link2 :size="14" /> 插入 / 编辑链接</button>
        <div class="menu-divider" />
        <div class="grid grid-cols-3 gap-0.5">
          <button type="button" class="menu-item !justify-center" :class="{ 'menu-item-active': active('bold') }" @click="run(() => command('bold'))"><Bold :size="14" /> 加粗</button>
          <button type="button" class="menu-item !justify-center" :class="{ 'menu-item-active': active('italic') }" @click="run(() => command('italic'))"><Italic :size="14" /> 斜体</button>
          <button type="button" class="menu-item !justify-center" :class="{ 'menu-item-active': active('underline') }" @click="run(() => command('underline'))"><Underline :size="14" /> 下划线</button>
          <button type="button" class="menu-item !justify-center" :class="{ 'menu-item-active': active('strike') }" @click="run(() => command('strike'))"><Strikethrough :size="14" /> 删除线</button>
          <button type="button" class="menu-item !justify-center" :class="{ 'menu-item-active': active('highlight') }" @click="run(() => command('highlight'))"><Highlighter :size="14" /> 高亮</button>
          <button type="button" class="menu-item !justify-center" @click="run(() => command('clear'))"><RemoveFormatting :size="14" /> 清格式</button>
        </div>
      </template>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Editor } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import { showFailToast } from 'vant'
import {
  ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine, Bold, ClipboardPaste,
  Columns3, Copy, Highlighter, Italic, Link2, ListChecks, Merge, RemoveFormatting, Rows3,
  Scissors, Split, SquareDashedMousePointer, Strikethrough, Table2, Trash2, Underline,
} from 'lucide-vue-next'
import { copyText, escapeHtml } from '../lib/utils'
import type { EditorCommand } from '../types'
import {
  selectCellAt, selectColumnAt, selectRowAt, selectTableAt,
} from '../editor/tableSelection'

const props = defineProps<{ editor: Editor }>()
const emit = defineEmits<{ link: [] }>()

const menu = ref<HTMLElement | null>(null)
const open = ref(false)
const inTable = ref(false)
const canMerge = ref(false)
const canSplit = ref(false)
const left = ref(0)
const top = ref(0)

function active(name: string): boolean {
  return props.editor.isActive(name)
}

function close(): void {
  open.value = false
}

function command(name: EditorCommand): void {
  const chain = props.editor.chain().focus()
  switch (name) {
    case 'bold': chain.toggleBold().run(); break
    case 'italic': chain.toggleItalic().run(); break
    case 'underline': chain.toggleUnderline().run(); break
    case 'strike': chain.toggleStrike().run(); break
    case 'highlight': chain.toggleHighlight().run(); break
    case 'clear': chain.unsetAllMarks().clearNodes().run(); break
    case 'addRowBefore': chain.addRowBefore().run(); break
    case 'addRowAfter': chain.addRowAfter().run(); break
    case 'addColumnBefore': chain.addColumnBefore().run(); break
    case 'addColumnAfter': chain.addColumnAfter().run(); break
    case 'deleteRow': chain.deleteRow().run(); break
    case 'deleteColumn': chain.deleteColumn().run(); break
    case 'deleteTable': chain.deleteTable().run(); break
    case 'mergeCells': chain.mergeCells().run(); break
    case 'splitCell': chain.splitCell().run(); break
    case 'toggleHeaderRow': chain.toggleHeaderRow().run(); break
  }
}

function run(action: () => void): void {
  action()
  close()
}

function selectCell(): void {
  selectCellAt(props.editor.view)
}

function selectRow(): void {
  selectRowAt(props.editor.view)
}

function selectColumn(): void {
  selectColumnAt(props.editor.view)
}

function selectTable(): void {
  selectTableAt(props.editor.view)
}

function selectAll(): void {
  props.editor.chain().focus().selectAll().run()
}

function selectedText(): string {
  const { from, to } = props.editor.state.selection
  return props.editor.state.doc.textBetween(from, to, '\n')
}

async function copySelection(): Promise<void> {
  const text = selectedText()
  if (!text) {
    showFailToast('请先选择要复制的内容')
    return
  }
  if (!(await copyText(text))) showFailToast('复制失败，请使用 Ctrl+C')
}

async function cutSelection(): Promise<void> {
  const text = selectedText()
  if (!text) {
    showFailToast('请先选择要剪切的内容')
    return
  }
  if (!(await copyText(text))) {
    showFailToast('剪切失败，请使用 Ctrl+X')
    return
  }
  props.editor.chain().focus().deleteSelection().run()
}

async function pasteSelection(): Promise<void> {
  try {
    const text = await navigator.clipboard.readText()
    if (!text) return
    const html = text.split(/\r?\n/).map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`).join('')
    props.editor.chain().focus().insertContent(html).run()
  } catch {
    showFailToast('浏览器未允许读取剪贴板，请使用 Ctrl+V')
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function onContextMenu(event: MouseEvent): void {
  const view = props.editor.view
  const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
  if (!coords) return
  event.preventDefault()
  event.stopPropagation()
  // 右键位置不在当前选区内时，把光标移到点击处，让菜单操作作用于该单元格/段落。
  const { from, to } = view.state.selection
  if (coords.pos < from || coords.pos > to) {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, coords.pos)))
  }
  inTable.value = props.editor.isActive('table')
  canMerge.value = props.editor.can().mergeCells()
  canSplit.value = props.editor.can().splitCell()
  const menuHeight = inTable.value ? 356 : 232
  left.value = Math.round(clamp(event.clientX, 8, window.innerWidth - 248))
  top.value = Math.round(clamp(event.clientY, 8, (window.visualViewport?.height ?? window.innerHeight) - menuHeight))
  open.value = true
}

function onDocumentMouseDown(event: MouseEvent): void {
  if (!open.value) return
  if (menu.value?.contains(event.target as Node)) return
  close()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
}

onMounted(() => {
  const dom = props.editor.view.dom as HTMLElement
  dom.addEventListener('contextmenu', onContextMenu)
  document.addEventListener('mousedown', onDocumentMouseDown, true)
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('scroll', close, { capture: true, passive: true })
  window.addEventListener('resize', close)
})

onBeforeUnmount(() => {
  const dom = props.editor.view.dom as HTMLElement
  dom.removeEventListener('contextmenu', onContextMenu)
  document.removeEventListener('mousedown', onDocumentMouseDown, true)
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('scroll', close, { capture: true })
  window.removeEventListener('resize', close)
})
</script>

<style scoped>
.context-menu {
  position: fixed;
  z-index: 70;
  width: 240px;
  padding: 6px;
  border: 1px solid #e4e4e7;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 16px 40px rgb(24 24 27 / 16%);
  animation: menu-in 120ms ease-out;
}
.menu-section {
  padding: 4px 8px;
  color: #a1a1aa;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.02em;
}
.menu-item {
  display: flex;
  height: 30px;
  width: 100%;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 8px;
  padding: 0 6px;
  color: #52525b;
  font-size: 11px;
  font-weight: 500;
  transition: background 120ms ease, color 120ms ease;
}
.menu-item:hover:not(:disabled) {
  background: #f4f4f5;
  color: #18181b;
}
.menu-item:disabled {
  opacity: 0.35;
}
.menu-item-active {
  background: #18181b;
  color: #fff;
}
.menu-divider {
  height: 1px;
  margin: 4px 6px;
  background: #f4f4f5;
}
@keyframes menu-in {
  from { opacity: 0; transform: translateY(4px) scale(0.98); }
  to { opacity: 1; transform: none; }
}
</style>
