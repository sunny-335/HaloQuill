<template>
  <NodeViewWrapper
    as="span"
    class="content-widget-inline"
    :class="{ 'ProseMirror-selectednode': selected }"
    :title="`${definition?.title ?? node.attrs.tag}（点击编辑）`"
    @click.stop="edit"
  >
    <span class="widget-inline-tag">{{ definition?.title ?? node.attrs.tag }}</span>
    <span class="widget-inline-text">{{ label }}</span>
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { contentWidgetText, findContentWidget } from './contentWidgetCatalog'

const props = defineProps(nodeViewProps)

const definition = computed(() => findContentWidget(String(props.node.attrs.tag ?? '')))
const label = computed(() => {
  const html = contentWidgetText(String(props.node.attrs.html ?? ''))
  if (html) return html.length > 40 ? `${html.slice(0, 40)}…` : html
  const attrs = (props.node.attrs.attrs ?? {}) as Record<string, string>
  return attrs.text || attrs.note || attrs.tip || attrs.code || attrs.label || '点击编辑'
})

function edit(): void {
  const position = props.getPos()
  if (typeof position !== 'number') return
  props.editor.storage.contentWidgetInline.openEditor(position)
}
</script>

<style scoped>
.content-widget-inline {
  @apply mx-0.5 inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-1.5 py-0.5 align-baseline text-xs text-zinc-600 transition hover:border-zinc-400 hover:bg-zinc-100;
}

.widget-inline-tag {
  @apply rounded bg-zinc-200 px-1 text-[10px] font-medium text-zinc-600;
}

.widget-inline-text {
  @apply truncate text-[12px];
}
</style>
