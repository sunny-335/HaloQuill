<template>
  <van-popup :show="show" position="bottom" round teleport="body" @update:show="(value: boolean) => emit('update:show', value)">
    <form class="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" @submit.prevent="confirm">
      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-base font-semibold">{{ position === null ? `插入${inline ? '行内' : '块级'}公式` : '编辑公式' }}</h2>
        <button type="button" class="header-icon" aria-label="关闭" @click="emit('update:show', false)"><X :size="19" /></button>
      </div>
      <label class="mb-2 block text-xs font-medium text-zinc-500" for="formula-latex">LaTeX</label>
      <textarea
        id="formula-latex"
        ref="inputEl"
        v-model="draft"
        rows="4"
        spellcheck="false"
        class="w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-sm outline-none focus:border-zinc-500 focus:bg-white"
        placeholder="例如：E = mc^2"
      />
      <div class="mt-3 min-h-[52px] overflow-x-auto rounded-xl border border-zinc-100 bg-white px-3 py-2 text-center text-zinc-800">
        <span v-if="preview" v-html="preview" />
        <span v-else class="text-xs text-zinc-400">{{ draft.trim() ? '公式语法有误，请检查括号与命令' : '输入后这里会实时预览' }}</span>
      </div>
      <p class="mt-2 text-[11px] text-zinc-400">支持 KaTeX 语法；同一段落输入 $公式$ 会自动转成行内公式，输入 $$公式$$ 会自动转成块级公式。</p>
      <div class="mt-5 flex gap-2">
        <button v-if="position !== null" type="button" class="h-11 rounded-xl border border-red-200 px-4 text-xs font-medium text-red-500" @click="remove">删除公式</button>
        <button type="submit" class="h-11 flex-1 rounded-xl bg-zinc-900 text-sm font-medium text-white">完成</button>
      </div>
    </form>
  </van-popup>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { renderMathHtml } from '../editor/math'

const props = defineProps<{
  show: boolean
  inline: boolean
  content: string
  position: number | null
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  save: [content: string]
  remove: []
}>()

const draft = ref('')
const inputEl = ref<HTMLTextAreaElement>()
const preview = computed(() => renderMathHtml(draft.value.trim(), !props.inline))

watch(() => props.show, (visible) => {
  if (!visible) return
  draft.value = props.content
  void nextTick(() => inputEl.value?.focus())
}, { immediate: true })

function confirm(): void {
  emit('save', draft.value.trim())
  emit('update:show', false)
}

function remove(): void {
  emit('remove')
  emit('update:show', false)
}
</script>

<style scoped>
.header-icon {
  @apply flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900;
}
</style>
