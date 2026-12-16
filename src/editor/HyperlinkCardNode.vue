<template>
  <NodeViewWrapper
    :as="inline ? 'span' : 'div'"
    class="hyperlink-card-node"
    :class="inline ? 'hyperlink-card-inline' : 'hyperlink-card-block'"
    :title="`${href}（点击编辑）`"
    @click.stop="edit"
  >
    <template v-if="inline">
      <Link2 :size="12" class="shrink-0 text-zinc-400" />
      <span class="truncate">{{ display }}</span>
    </template>
    <template v-else>
      <div class="flex min-w-0 items-center gap-3">
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500">
          <Link2 :size="17" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-semibold text-zinc-800">{{ href ? host : '链接卡片' }}</p>
          <p class="truncate text-xs text-zinc-400">{{ href || '点击填写链接地址' }}</p>
        </div>
        <span class="shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500">{{ themeLabel }}</span>
        <button type="button" class="shrink-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900" @click.stop="edit">编辑</button>
      </div>
    </template>
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { Link2 } from 'lucide-vue-next'

const props = defineProps(nodeViewProps)

const inline = computed(() => props.node.type.name === 'hyperlinkInlineCard')
const href = computed(() => String(props.node.attrs.href ?? ''))
const host = computed(() => {
  try {
    return new URL(href.value).hostname.replace(/^www\./, '') || href.value
  } catch {
    return href.value
  }
})
const display = computed(() => host.value || '链接卡片')
const themeLabel = computed(() => ({
  regular: '常规',
  small: '紧凑',
  grid: '网格',
}[String(props.node.attrs.theme ?? 'regular')] ?? '常规'))

function edit(): void {
  const position = props.getPos()
  if (typeof position !== 'number') return
  const storage = inline.value ? props.editor.storage.hyperlinkInlineCard : props.editor.storage.hyperlinkCard
  storage.openEditor(position)
}
</script>

<style scoped>
.hyperlink-card-block {
  margin: 1.1em 0;
  @apply rounded-xl border border-zinc-200 bg-white px-3 py-2.5 transition hover:border-zinc-300;
}

.hyperlink-card-inline {
  @apply mx-0.5 inline-flex max-w-[220px] cursor-pointer items-center gap-1 rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-1.5 py-0.5 align-baseline text-xs text-zinc-600 transition hover:border-zinc-400 hover:bg-zinc-100;
}
</style>
