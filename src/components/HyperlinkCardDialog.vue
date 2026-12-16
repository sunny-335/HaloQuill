<template>
  <van-popup :show="show" position="bottom" round teleport="body" @update:show="(value: boolean) => emit('update:show', value)">
    <form class="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" @submit.prevent="confirm">
      <div class="mb-5 flex items-center justify-between">
        <h2 class="text-base font-semibold">{{ position === null ? '插入链接卡片' : '编辑链接卡片' }}</h2>
        <button type="button" class="header-icon" aria-label="关闭" @click="emit('update:show', false)"><X :size="19" /></button>
      </div>
      <label class="mb-2 block text-xs font-medium text-zinc-500" for="card-href">链接地址</label>
      <input id="card-href" v-model="draftHref" class="dialog-input" placeholder="https://example.com" autocomplete="url" inputmode="url" />
      <template v-if="!inline">
        <label class="mb-2 mt-4 block text-xs font-medium text-zinc-500" for="card-theme">卡片风格</label>
        <select id="card-theme" v-model="draftTheme" class="dialog-input">
          <option value="regular">常规卡片</option>
          <option value="small">紧凑卡片</option>
          <option value="grid">网格卡片</option>
        </select>
      </template>
      <label class="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
        <span class="text-xs text-zinc-600">在新窗口中打开</span>
        <van-switch v-model="newWindow" size="20px" />
      </label>
      <p class="mt-2 text-[11px] text-zinc-400">卡片的标题、描述与封面由「编辑器超链接卡片」插件在前台读取，正文里只保存链接本身。</p>
      <div class="mt-5 flex gap-2">
        <button v-if="position !== null" type="button" class="h-11 rounded-xl border border-red-200 px-4 text-xs font-medium text-red-500" @click="remove">删除卡片</button>
        <button type="submit" class="h-11 flex-1 rounded-xl bg-zinc-900 text-sm font-medium text-white">完成</button>
      </div>
    </form>
  </van-popup>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { showFailToast } from 'vant'
import { normalizeLink } from '../lib/utils'

const props = defineProps<{
  show: boolean
  inline: boolean
  href: string
  target: string
  theme: string
  position: number | null
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  save: [value: { href: string; target: string; theme: string }]
  remove: []
}>()

const draftHref = ref('')
const draftTheme = ref('regular')
const newWindow = ref(true)

watch(() => props.show, (visible) => {
  if (!visible) return
  draftHref.value = props.href
  draftTheme.value = props.theme || 'regular'
  newWindow.value = (props.target || '_self') !== '_self'
}, { immediate: true })

function confirm(): void {
  const href = normalizeLink(draftHref.value)
  if (!href) {
    showFailToast('请输入有效的 HTTP、HTTPS 或站内链接')
    return
  }
  emit('save', {
    href,
    target: newWindow.value ? '_blank' : '_self',
    theme: props.inline ? 'regular' : draftTheme.value,
  })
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

.dialog-input {
  @apply h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none focus:border-zinc-500 focus:bg-white;
}
</style>
