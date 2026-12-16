<template>
  <NodeViewWrapper as="div" class="content-widget-block" :class="{ 'ProseMirror-selectednode': selected }" data-drag-handle>
    <div class="widget-shell">
      <div class="widget-head">
        <span class="widget-category">{{ definition?.category ?? '组件' }}</span>
        <span class="widget-title">{{ definition?.title ?? node.attrs.tag }}</span>
        <code class="widget-tag">{{ node.attrs.tag }}</code>
        <button type="button" class="widget-edit" @click.stop="edit">编辑</button>
      </div>
      <div class="widget-preview cw-preview" v-html="previewHtml" />
    </div>
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { findContentWidget } from './contentWidgetCatalog'
import { renderContentWidgetPreview } from './contentWidgetPreview'

const props = defineProps(nodeViewProps)

const definition = computed(() => findContentWidget(String(props.node.attrs.tag ?? '')))
const previewHtml = computed(() => renderContentWidgetPreview(
  String(props.node.attrs.tag ?? ''),
  (props.node.attrs.attrs ?? {}) as Record<string, string>,
  String(props.node.attrs.html ?? ''),
))

function edit(): void {
  const position = props.getPos()
  if (typeof position !== 'number') return
  props.editor.storage.contentWidgetBlock.openEditor(position)
}
</script>

<style scoped>
.content-widget-block {
  margin: 1.1em 0;
}

.widget-shell {
  @apply rounded-xl border border-zinc-200 bg-white px-3 py-2.5 transition hover:border-zinc-300;
}

.widget-head {
  @apply flex flex-wrap items-center gap-2;
}

.widget-category {
  @apply rounded-md bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-white;
}

.widget-title {
  @apply text-xs font-semibold text-zinc-800;
}

.widget-tag {
  @apply rounded bg-white px-1.5 py-0.5 text-[10px] text-zinc-400 ring-1 ring-zinc-200;
}

.widget-edit {
  @apply ml-auto rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900;
}

.widget-preview {
  @apply mt-2.5;
}
</style>
