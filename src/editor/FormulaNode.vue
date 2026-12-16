<template>
  <NodeViewWrapper
    :as="display ? 'div' : 'span'"
    class="formula-node"
    :class="display ? 'formula-block' : 'formula-inline'"
    :title="latex ? '点击编辑公式' : '点击输入 LaTeX 公式'"
    @click.stop="edit"
  >
    <span v-if="rendered" class="formula-rendered" v-html="rendered" />
    <span v-else class="formula-empty">{{ display ? '点击输入块级公式' : '公式' }}</span>
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { renderMathHtml } from './math'

const props = defineProps(nodeViewProps)

const display = computed(() => props.node.type.name === 'formulaBlock')
const latex = computed(() => String(props.node.attrs.content ?? ''))
const rendered = computed(() => renderMathHtml(latex.value, display.value))

function edit(): void {
  const position = props.getPos()
  if (typeof position !== 'number') return
  const storage = display.value ? props.editor.storage.formulaBlock : props.editor.storage.formulaInline
  storage.openEditor(position, !display.value)
}
</script>

<style scoped>
.formula-block {
  @apply my-4 cursor-pointer rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-4 py-3 text-center transition hover:border-zinc-300;
}

.formula-inline {
  @apply mx-0.5 inline-block cursor-pointer rounded border border-dashed border-zinc-200 px-1 py-0.5 align-baseline transition hover:border-zinc-300 hover:bg-zinc-50;
}

.formula-rendered {
  @apply inline-block max-w-full overflow-x-auto;
}

.formula-empty {
  @apply text-xs text-zinc-400;
}
</style>
