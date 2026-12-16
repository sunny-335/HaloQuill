<template>
  <van-popup :show="show" position="bottom" round teleport="body" class="widget-editor-popup" @update:show="(value: boolean) => emit('update:show', value)">
    <div class="flex max-h-[86vh] flex-col">
      <header class="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-4">
        <div class="min-w-0">
          <h2 class="truncate text-base font-semibold">{{ mode === 'insert' ? '插入' : '编辑' }}{{ definition?.title ?? '文章组件' }}</h2>
          <p class="mt-0.5 truncate text-[11px] text-zinc-400"><code>{{ definition?.tag }}</code> · {{ definition?.description }}</p>
        </div>
        <button type="button" class="header-icon" aria-label="关闭" @click="emit('update:show', false)"><X :size="19" /></button>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <template v-if="definition">
          <div v-if="definition.fields.length" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div v-for="field in definition.fields" :key="field.name" :class="field.type === 'textarea' ? 'sm:col-span-2' : ''">
              <label class="mb-1.5 block text-xs font-medium text-zinc-500" :for="`widget-${field.name}`">{{ field.label }}</label>
              <select
                v-if="field.type === 'select'"
                :id="`widget-${field.name}`"
                v-model="draftAttrs[field.name]"
                class="dialog-input h-11"
              >
                <option v-for="option in selectOptions(field)" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
              <label
                v-else-if="field.type === 'checkbox'"
                class="flex h-11 cursor-pointer items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3"
              >
                <span class="text-xs text-zinc-600">启用</span>
                <van-switch :model-value="isWidgetFlagOn(draftAttrs[field.name])" size="20px" @update:model-value="(value: boolean) => setFlag(field.name, value)" />
              </label>
              <textarea
                v-else-if="field.type === 'textarea'"
                :id="`widget-${field.name}`"
                v-model="draftAttrs[field.name]"
                rows="2"
                class="dialog-input min-h-[64px] resize-y py-2"
                :placeholder="field.placeholder"
              />
              <input
                v-else
                :id="`widget-${field.name}`"
                v-model="draftAttrs[field.name]"
                class="dialog-input h-11"
                :placeholder="field.placeholder"
              />
            </div>
          </div>

          <div v-if="hasContent" class="mt-4">
            <label class="mb-1.5 block text-xs font-medium text-zinc-500" for="widget-content">{{ definition.contentLabel ?? '内容' }}</label>
            <textarea
              id="widget-content"
              v-model="draftHtml"
              rows="5"
              :class="['dialog-input min-h-[112px] resize-y py-2', isHtmlContent ? 'font-mono text-xs' : '']"
              :placeholder="definition.contentPlaceholder"
            />
          </div>

          <div v-if="extras.length" class="mt-4">
            <p class="mb-1.5 text-xs font-medium text-zinc-500">其它属性</p>
            <div v-for="name in extras" :key="name" class="mb-2 flex items-center gap-2">
              <code class="w-32 shrink-0 truncate text-[11px] text-zinc-500">{{ name }}</code>
              <input v-model="draftAttrs[name]" class="dialog-input h-9 flex-1" :aria-label="name" />
              <button type="button" class="dialog-remove" :aria-label="`删除属性 ${name}`" @click="removeAttribute(name)"><Trash2 :size="15" /></button>
            </div>
          </div>

          <div class="mt-3 flex flex-wrap items-end gap-2">
            <div class="min-w-0 flex-1">
              <label class="mb-1.5 block text-[11px] text-zinc-400" for="widget-extra-name">新增属性</label>
              <input id="widget-extra-name" v-model="extraName" class="dialog-input h-9" placeholder="属性名，如 class" />
            </div>
            <div class="min-w-0 flex-1">
              <label class="mb-1.5 block text-[11px] text-zinc-400" for="widget-extra-value">属性值</label>
              <input id="widget-extra-value" v-model="extraValue" class="dialog-input h-9" placeholder="属性值" />
            </div>
            <button type="button" class="dialog-secondary h-9" @click="addAttribute">添加</button>
          </div>

          <p class="mt-4 rounded-xl bg-zinc-50 px-3 py-2 text-[11px] leading-relaxed text-zinc-400">
            保存后正文里仍然是标准的 <code>{{ definition.tag }}</code> 标签，Halo 前台会由插件渲染；未在此表单中出现的属性会原样保留。
          </p>
        </template>
      </div>

      <footer class="flex shrink-0 gap-2 border-t border-zinc-100 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button v-if="mode === 'edit'" type="button" class="h-11 rounded-xl border border-red-200 px-4 text-xs font-medium text-red-500" @click="remove">删除组件</button>
        <button type="button" class="h-11 rounded-xl border border-zinc-200 px-4 text-xs font-medium text-zinc-600" @click="emit('update:show', false)">取消</button>
        <button type="button" class="h-11 flex-1 rounded-xl bg-zinc-900 text-sm font-medium text-white" @click="confirm">{{ mode === 'insert' ? '插入' : '保存' }}</button>
      </footer>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2, X } from 'lucide-vue-next'
import { showFailToast } from 'vant'
import {
  isWidgetFlagOn,
  type ContentWidgetDefinition,
  type ContentWidgetField,
  type ContentWidgetOption,
} from '../editor/contentWidgetCatalog'

const props = defineProps<{
  show: boolean
  mode: 'insert' | 'edit'
  definition: ContentWidgetDefinition | null
  attrs: Record<string, string>
  html: string
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  confirm: [value: { attrs: Record<string, string>; html: string }]
  remove: []
}>()

const draftAttrs = ref<Record<string, string>>({})
const draftHtml = ref('')
const extraName = ref('')
const extraValue = ref('')

const fieldNames = computed(() => new Set((props.definition?.fields ?? []).map((field) => field.name)))
const extras = computed(() => Object.keys(draftAttrs.value).filter((name) => !fieldNames.value.has(name)))
const hasContent = computed(() => Boolean(props.definition?.innerHTML !== undefined || draftHtml.value))
const isHtmlContent = computed(() => Boolean(props.definition?.contentLabel?.includes('HTML')))

watch(() => props.show, (visible) => {
  if (!visible) return
  const attrs: Record<string, string> = { ...props.attrs }
  for (const field of props.definition?.fields ?? []) {
    if (attrs[field.name] === undefined) attrs[field.name] = ''
  }
  draftAttrs.value = attrs
  draftHtml.value = props.html
  extraName.value = ''
  extraValue.value = ''
})

function selectOptions(field: ContentWidgetField): ContentWidgetOption[] {
  const options = field.options ?? []
  const current = draftAttrs.value[field.name] ?? ''
  if (current && !options.some((option) => option.value === current)) {
    return [{ value: current, label: `${current}（当前值）` }, ...options]
  }
  return options
}

function setFlag(name: string, value: boolean): void {
  if (value) draftAttrs.value[name] = 'true'
  else delete draftAttrs.value[name]
}

function removeAttribute(name: string): void {
  delete draftAttrs.value[name]
}

function addAttribute(): void {
  const name = extraName.value.trim()
  if (!name || !/^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/.test(name)) return
  draftAttrs.value[name] = extraValue.value
  extraName.value = ''
  extraValue.value = ''
}

function confirm(): void {
  // 图片、PDF 与 B 站视频缺少地址时前台是空白块，插入/保存前先提醒作者补全。
  const tag = props.definition?.tag
  if ((tag === 'xhhao-com-pic' || tag === 'xhhao-com-pdf') && !(draftAttrs.value.src ?? '').trim()) {
    showFailToast(tag === 'xhhao-com-pic' ? '请填写图片地址' : '请填写 PDF 地址')
    return
  }
  if (tag === 'xhhao-com-bilibili'
    && !(draftAttrs.value.bvid ?? '').trim()
    && !(draftAttrs.value.aid ?? '').trim()) {
    showFailToast('请填写 BV 号或 AV 号')
    return
  }
  // 原有属性原样保留；表单新增但留空的字段不写回，避免给组件凭空加上空属性。
  const attrs: Record<string, string> = {}
  for (const [name, value] of Object.entries(draftAttrs.value)) {
    if (value === '' && props.attrs[name] === undefined) continue
    attrs[name] = value
  }
  emit('confirm', { attrs, html: draftHtml.value })
  emit('update:show', false)
}

function remove(): void {
  emit('remove')
  emit('update:show', false)
}
</script>

<style scoped>
.header-icon {
  @apply flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900;
}

.dialog-input {
  @apply w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm outline-none focus:border-zinc-500 focus:bg-white;
}

.dialog-secondary {
  @apply shrink-0 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900;
}

.dialog-remove {
  @apply flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 transition hover:border-red-200 hover:text-red-500;
}
</style>
