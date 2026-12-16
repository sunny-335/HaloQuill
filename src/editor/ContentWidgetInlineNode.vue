<template>
  <NodeViewWrapper
    as="span"
    class="content-widget-inline"
    :class="{ 'ProseMirror-selectednode': selected }"
    :title="`${definition?.title ?? node.attrs.tag}（点击编辑）`"
    @click.stop="edit"
  >
    <span class="cw-preview cw-preview-inline" v-html="previewHtml" />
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
  props.editor.storage.contentWidgetInline.openEditor(position)
}
</script>

<style scoped>
.content-widget-inline {
  @apply mx-0.5 cursor-pointer rounded align-baseline transition;
}

.content-widget-inline:hover {
  outline: 1px dashed #a1a1aa;
  outline-offset: 2px;
}
</style>
