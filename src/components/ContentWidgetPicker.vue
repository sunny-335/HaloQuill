<template>
  <van-popup :show="show" position="bottom" round teleport="body" class="widget-picker-popup" @update:show="(value: boolean) => emit('update:show', value)">
    <div class="flex max-h-[80vh] flex-col">
      <header class="shrink-0 px-5 pt-5">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-base font-semibold">插入文章组件</h2>
            <p class="mt-0.5 text-[11px] text-zinc-400">需要 Halo 已启用「文章组件」插件，前台才会渲染为对应样式。</p>
          </div>
          <button type="button" class="header-icon" aria-label="关闭" @click="emit('update:show', false)"><X :size="19" /></button>
        </div>
        <input v-model="query" class="dialog-input" placeholder="搜索组件名称或标签，如 提示、tab、progress" aria-label="搜索组件" />
      </header>
      <div class="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <p v-if="!groups.length" class="py-8 text-center text-xs text-zinc-400">没有匹配的组件</p>
        <section v-for="group in groups" :key="group.category" class="mb-4">
          <h3 class="mb-2 text-[11px] font-semibold text-zinc-400">{{ group.category }}</h3>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              v-for="item in group.items"
              :key="item.tag"
              type="button"
              class="widget-option"
              @click="choose(item)"
            >
              <span class="flex items-center gap-2">
                <span class="text-xs font-semibold text-zinc-800">{{ item.title }}</span>
                <span class="rounded bg-zinc-100 px-1 py-0.5 text-[10px] text-zinc-500">{{ item.kind === 'inline' ? '行内' : '块级' }}</span>
              </span>
              <span class="mt-1 block text-[11px] leading-relaxed text-zinc-400">{{ item.description }}</span>
              <code class="mt-1 block truncate text-[10px] text-zinc-300">{{ item.tag }}</code>
            </button>
          </div>
        </section>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { X } from 'lucide-vue-next'
import {
  CONTENT_WIDGET_CATEGORIES,
  INSERTABLE_CONTENT_WIDGETS,
  type ContentWidgetDefinition,
} from '../editor/contentWidgetCatalog'

defineProps<{ show: boolean }>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  select: [definition: ContentWidgetDefinition]
}>()

const query = ref('')

const groups = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  const matches = INSERTABLE_CONTENT_WIDGETS.filter((item) => (
    !keyword
    || item.title.toLowerCase().includes(keyword)
    || item.tag.toLowerCase().includes(keyword)
    || item.category.toLowerCase().includes(keyword)
    || item.description.toLowerCase().includes(keyword)
  ))
  return CONTENT_WIDGET_CATEGORIES
    .map((category) => ({ category, items: matches.filter((item) => item.category === category) }))
    .filter((group) => group.items.length)
})

function choose(definition: ContentWidgetDefinition): void {
  emit('select', definition)
  query.value = ''
}
</script>

<style scoped>
.header-icon {
  @apply flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900;
}

.dialog-input {
  @apply h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none focus:border-zinc-500 focus:bg-white;
}

.widget-option {
  @apply w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-left transition hover:border-zinc-400 hover:bg-zinc-50;
}
</style>
