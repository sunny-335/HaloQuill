<template>
  <NodeViewWrapper as="figure" class="gallery-block">
    <div class="rounded-xl border border-zinc-200 bg-white">
      <div v-if="images.length" ref="grid" class="gallery-preview overflow-hidden" contenteditable="false">
        <div
          v-for="(row, rowIndex) in rows"
          :key="`row-${rowIndex}`"
          :ref="(element) => setRowRef(element as HTMLElement | null, rowIndex)"
          class="gallery-row"
          :style="{ gap: `${gap}px`, marginTop: rowIndex ? `${gap}px` : '0' }"
        >
          <div
            v-for="item in row"
            :key="`${item.image.src}-${item.index}`"
            class="gallery-item group relative overflow-hidden bg-zinc-50"
            :style="itemStyle(item.image)"
          >
            <img
              :src="item.image.src"
              :alt="item.image.alt || ''"
              class="block w-full"
              :style="layout === 'square' ? 'height:100%;object-fit:cover' : 'height:auto'"
              draggable="false"
              @load="syncAspectRatio($event, item.index)"
            />
            <span class="gallery-index pointer-events-none absolute left-1.5 top-1.5 rounded bg-zinc-900/60 px-1.5 py-0.5 text-[10px] text-white opacity-0 transition group-hover:opacity-100">{{ item.index + 1 }}</span>
            <button
              type="button"
              class="gallery-no-drag absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-white/90 text-zinc-500 opacity-100 shadow-sm sm:opacity-0 sm:transition sm:group-hover:opacity-100"
              aria-label="移除图片"
              @click.stop="removeImage(item.index)"
            ><X :size="14" /></button>
          </div>
        </div>
      </div>
      <div v-else class="m-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-5 py-7 text-center" contenteditable="false">
        <Images class="mx-auto text-zinc-400" :size="28" stroke-width="1.5" />
        <p class="mt-3 text-sm font-medium text-zinc-600">图片集</p>
        <p class="mt-1 text-xs text-zinc-400">一次添加多张图片，按 Halo 图片集格式展示</p>
        <button type="button" class="gallery-action mt-4" @click="openLibrary"><Images :size="15" /> 从附件库添加</button>
      </div>
    </div>
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { Images, X } from 'lucide-vue-next'
import Sortable from 'sortablejs'
import type { GalleryImage } from './MediaBlocks'

const props = defineProps(nodeViewProps)
const grid = ref<HTMLElement>()
let sortables: Sortable[] = []
const rowElements = new Map<number, HTMLElement>()

const images = computed(() => (props.node.attrs.images ?? []) as GalleryImage[])
const groupSize = computed(() => Math.min(10, Math.max(1, Number(props.node.attrs.groupSize) || 3)))
const layout = computed(() => String(props.node.attrs.layout || 'auto'))
const gap = computed(() => {
  const value = Number(props.node.attrs.gap ?? 8)
  // 0 是上一版错误的无缝默认值，统一显示为 8px。
  return Number.isNaN(value) || value <= 0 ? 8 : value
})

interface GalleryRowItem {
  image: GalleryImage
  index: number
}

/** 按「每行 N 张」切分，行内宽度按原始比例分配，整行自然等高。 */
const rows = computed<GalleryRowItem[][]>(() => {
  const size = groupSize.value
  const result: GalleryRowItem[][] = []
  images.value.forEach((image, index) => {
    const rowIndex = Math.floor(index / size)
    result[rowIndex] = result[rowIndex] || []
    result[rowIndex].push({ image, index })
  })
  return result
})

function itemStyle(image: GalleryImage): Record<string, string> {
  if (layout.value === 'square') return { flex: '1 1 0%', minWidth: '0', aspectRatio: '1 / 1' }
  const ratio = Number(image.aspectRatio) || 1
  return { flex: `${ratio} 1 0%`, minWidth: '0' }
}

function setRowRef(element: HTMLElement | null, index: number): void {
  if (element) rowElements.set(index, element)
  else rowElements.delete(index)
}

/** 图片加载后补齐真实宽高比：旧数据只有 1:1 时也能自动纠正为原始比例。 */
function syncAspectRatio(event: Event, index: number): void {
  if (layout.value === 'square') return
  const image = event.target as HTMLImageElement
  if (!image.naturalWidth || !image.naturalHeight) return
  const ratio = Math.round((image.naturalWidth / image.naturalHeight) * 1000) / 1000
  const current = Number(images.value[index]?.aspectRatio) || 0
  if (Math.abs(current - ratio) < 0.01) return
  const next = images.value.map((item, currentIndex) => (
    currentIndex === index ? { ...item, aspectRatio: ratio } : item
  ))
  props.updateAttributes({ images: next })
}

function removeImage(index: number): void {
  props.updateAttributes({ images: images.value.filter((_, current) => current !== index) })
}

function openLibrary(): void {
  const position = props.getPos()
  if (typeof position === 'number') props.editor.storage.galleryBlock.openLibrary(position)
}

/** 每行独立初始化拖拽，行内可长按排序，避免跨行拖动打乱等高排布。 */
function rebuildSortables(): void {
  sortables.forEach((instance) => instance.destroy())
  sortables = []
  const size = groupSize.value
  rowElements.forEach((element, rowIndex) => {
    sortables.push(Sortable.create(element, {
      animation: 150,
      // 移动端长按 250ms 启动拖拽，桌面端直接拖动
      delay: 250,
      delayOnTouchOnly: true,
      touchStartThreshold: 4,
      filter: '.gallery-no-drag',
      preventOnFilter: false,
      // 用统一的拖拽影子，并挂到 body 上，避免影子被块内 relative 容器裁切而错位。
      forceFallback: true,
      fallbackOnBody: true,
      fallbackTolerance: 3,
      ghostClass: 'gallery-ghost',
      chosenClass: 'gallery-chosen',
      dragClass: 'gallery-drag',
      onStart: (event) => {
        // 序号与删除按钮属于交互覆盖层，不应出现在拖拽影子里。
        event.item.classList.add('gallery-dragging')
      },
      onEnd: ({ oldIndex, newIndex, item }) => {
        item.classList.remove('gallery-dragging')
        if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return
        const offset = rowIndex * size
        const next = [...images.value]
        const [moved] = next.splice(offset + oldIndex, 1)
        next.splice(offset + newIndex, 0, moved)
        props.updateAttributes({ images: next })
      },
    }))
  })
}

watch(
  [rows, groupSize],
  async () => {
    await nextTick()
    rebuildSortables()
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  sortables.forEach((instance) => instance.destroy())
  sortables = []
})
</script>

<style scoped>
.gallery-block {
  margin: 1.25em 0;
}

.gallery-row {
  display: flex;
  flex-direction: row;
}

.gallery-item {
  cursor: grab;
}

.gallery-item:active {
  cursor: grabbing;
}

.gallery-action {
  @apply flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-40;
}

.gallery-dragging .gallery-index,
.gallery-dragging .gallery-no-drag {
  opacity: 0 !important;
}

.gallery-ghost {
  opacity: 0.4;
}

.gallery-chosen {
  border-color: #a1a1aa;
}
</style>
