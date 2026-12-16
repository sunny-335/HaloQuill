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

          <div v-if="listConfig && listMode" class="mt-4">
            <div class="mb-2 flex items-center justify-between gap-2">
              <p class="text-xs font-medium text-zinc-500">逐项编辑</p>
              <div class="flex items-center gap-2">
                <span class="shrink-0 text-[11px] text-zinc-400">共 {{ draftItems.length }} 项</span>
                <button v-if="isChatWidget" type="button" class="batch-toggle" @click="toggleBatch">
                  <Pencil :size="13" />批量编辑
                </button>
              </div>
            </div>

            <div v-if="batchOpen && isChatWidget" class="batch-panel">
              <p class="batch-guide">
                当前人物和消息已回填到下方，确认后整体替换列表。<br />
                人物行：<code>ID,昵称,头像,徽标</code>，可省略非必要项：<code>ID,昵称</code>、<code>ID,昵称,徽标</code>、<code>ID,昵称,,徽标</code><br />
                消息行：<code>ID,自己(0/1),消息内容</code>；系统消息：<code>sy,内容</code><br />
                分段标题 <code># 人物</code> / <code># 消息</code> 可以省略；分隔符支持逗号、竖线、分号或制表符。
              </p>
              <textarea
                v-model="batchText"
                rows="9"
                spellcheck="false"
                class="dialog-input min-h-[160px] resize-y py-2 font-mono text-xs"
                placeholder="# 人物&#10;xiaoming,小明,https://example.com/avatar.png,作者&#10;xiaohong,小红,,读者&#10;&#10;# 消息&#10;xiaoming,0,你好呀&#10;xiaoming,1,欢迎使用文章组件&#10;sy,小明 加入了群聊"
              />
              <div class="mt-2 flex items-center justify-between gap-2">
                <p class="batch-summary">{{ batchSummary }}</p>
                <div class="flex shrink-0 gap-2">
                  <button type="button" class="batch-clear" @click="batchText = ''">清空</button>
                  <button type="button" class="batch-apply" :disabled="!batchResult.items.length" @click="applyBatch">应用到列表</button>
                </div>
              </div>
              <ul v-if="batchResult.warnings.length" class="batch-warnings">
                <li v-for="warning in batchResult.warnings.slice(0, 3)" :key="warning">{{ warning }}</li>
                <li v-if="batchResult.warnings.length > 3">另有 {{ batchResult.warnings.length - 3 }} 条提示</li>
              </ul>
            </div>

            <p v-if="!draftItems.length" class="rounded-xl border border-dashed border-zinc-200 px-3 py-4 text-center text-[11px] text-zinc-400">
              还没有内容，点击下方按钮添加第一项。
            </p>

            <div v-for="(item, index) in draftItems" :key="index" class="item-card">
              <div class="item-head">
                <span class="item-index">第 {{ index + 1 }} 项</span>
                <span class="item-title">{{ widgetItemTitle(item) || '未命名' }}</span>
                <button type="button" class="item-action" :disabled="index === 0" aria-label="上移" @click="moveItem(index, -1)"><ChevronUp :size="15" /></button>
                <button type="button" class="item-action" :disabled="index === draftItems.length - 1" aria-label="下移" @click="moveItem(index, 1)"><ChevronDown :size="15" /></button>
                <button type="button" class="item-action item-remove" aria-label="删除这一项" @click="removeItem(index)"><Trash2 :size="15" /></button>
              </div>

              <div v-if="listConfig.fields.length" class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div v-for="field in listConfig.fields" :key="field.name">
                  <label class="mb-1 block text-[11px] text-zinc-400">{{ field.label }}</label>
                  <select
                    v-if="field.type === 'select'"
                    v-model="item.attrs[field.name]"
                    class="dialog-input h-9"
                  >
                    <option v-for="option in itemSelectOptions(field, item)" :key="option.value" :value="option.value">{{ option.label }}</option>
                  </select>
                  <label
                    v-else-if="field.type === 'checkbox'"
                    class="flex h-9 cursor-pointer items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3"
                  >
                    <span class="text-xs text-zinc-600">{{ field.label }}</span>
                    <van-switch :model-value="isWidgetFlagOn(item.attrs[field.name])" size="18px" @update:model-value="(value: boolean) => setItemFlag(item, field.name, value)" />
                  </label>
                  <textarea
                    v-else-if="field.type === 'textarea'"
                    v-model="item.attrs[field.name]"
                    rows="2"
                    class="dialog-input min-h-[56px] resize-y py-2 text-sm"
                    :placeholder="field.placeholder"
                  />
                  <input
                    v-else
                    v-model="item.attrs[field.name]"
                    class="dialog-input h-9"
                    :placeholder="field.placeholder"
                  />
                </div>
              </div>

              <div class="mt-2">
                <label class="mb-1 block text-[11px] text-zinc-400">{{ listConfig.contentLabel ?? '内容' }}</label>
                <textarea
                  v-model="item.html"
                  rows="2"
                  class="dialog-input min-h-[60px] resize-y py-2 text-sm"
                  :placeholder="listConfig.contentPlaceholder"
                />
              </div>
            </div>

            <button type="button" class="add-item" @click="addItem"><Plus :size="15" />添加一项</button>
          </div>

          <div v-if="hasContent && !(listConfig && listMode)" class="mt-4">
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
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import { showFailToast, showSuccessToast } from 'vant'
import {
  isWidgetFlagOn,
  type ContentWidgetDefinition,
  type ContentWidgetField,
  type ContentWidgetOption,
} from '../editor/contentWidgetCatalog'
import {
  createWidgetItem,
  parseWidgetItems,
  serializeWidgetItems,
  widgetItemTitle,
  type ContentWidgetItemData,
} from '../editor/contentWidgetItems'
import { formatChatBatch, parseChatBatch } from '../editor/chatBatch'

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
const draftItems = ref<ContentWidgetItemData[]>([])
const listMode = ref(false)
const extraName = ref('')
const extraValue = ref('')
const batchOpen = ref(false)
const batchText = ref('')

const listConfig = computed(() => props.definition?.list ?? null)
const isChatWidget = computed(() => props.definition?.tag === 'xhhao-com-chat')
const batchResult = computed(() => parseChatBatch(batchText.value))
const batchSummary = computed(() => {
  if (!batchText.value.trim()) return '可清空后重新输入，确认后会整体替换列表'
  const result = batchResult.value
  if (!result.items.length) return '没有识别到消息'
  return `识别到 ${result.characters} 位人物 · ${result.messages} 条消息${
    result.systemMessages ? `（系统 ${result.systemMessages} 条）` : ''
  }，将整体替换列表`
})
const syncAttribute = computed(() => listConfig.value?.syncAttribute?.attribute ?? '')
const fieldNames = computed(() => new Set((props.definition?.fields ?? []).map((field) => field.name)))
const extras = computed(() => Object.keys(draftAttrs.value)
  .filter((name) => !fieldNames.value.has(name) && name !== syncAttribute.value))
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
  batchOpen.value = false
  batchText.value = ''

  const config = listConfig.value
  if (!config) {
    listMode.value = false
    draftItems.value = []
    return
  }
  const parsed = parseWidgetItems(config, props.html, attrs)
  // 旧内容不是标准子项结构时退回原始 HTML 编辑，避免保存时把内容写丢。
  listMode.value = parsed.length > 0 || !(props.html ?? '').trim()
  draftItems.value = parsed
  for (const item of draftItems.value) {
    for (const field of config.fields) {
      if (field.type !== 'checkbox') continue
      if (isWidgetFlagOn(item.attrs[field.name])) item.attrs[field.name] = 'true'
      else delete item.attrs[field.name]
    }
  }
}, { immediate: true })

function selectOptions(field: ContentWidgetField): ContentWidgetOption[] {
  return optionsWithCurrent(field, draftAttrs.value[field.name] ?? '')
}

function itemSelectOptions(field: ContentWidgetField, item: ContentWidgetItemData): ContentWidgetOption[] {
  return optionsWithCurrent(field, item.attrs[field.name] ?? '')
}

function optionsWithCurrent(field: ContentWidgetField, current: string): ContentWidgetOption[] {
  const options = field.options ?? []
  if (current && !options.some((option) => option.value === current)) {
    return [{ value: current, label: `${current}（当前值）` }, ...options]
  }
  return options
}

function setFlag(name: string, value: boolean): void {
  if (value) draftAttrs.value[name] = 'true'
  else delete draftAttrs.value[name]
}

function setItemFlag(item: ContentWidgetItemData, name: string, value: boolean): void {
  if (value) item.attrs[name] = 'true'
  else delete item.attrs[name]
}

function addItem(): void {
  if (!listConfig.value) return
  draftItems.value.push(createWidgetItem(listConfig.value))
}

function toggleBatch(): void {
  batchOpen.value = !batchOpen.value
  if (batchOpen.value) batchText.value = formatChatBatch(draftItems.value)
}

function applyBatch(): void {
  const result = batchResult.value
  if (!result.items.length) {
    showFailToast('没有识别到可用的消息')
    return
  }
  draftItems.value = result.items
  showSuccessToast(`已更新 ${result.items.length} 条消息`)
  batchText.value = ''
  batchOpen.value = false
}

function removeItem(index: number): void {
  draftItems.value.splice(index, 1)
}

function moveItem(index: number, offset: number): void {
  const target = index + offset
  if (target < 0 || target >= draftItems.value.length) return
  const items = draftItems.value
  const [item] = items.splice(index, 1)
  items.splice(target, 0, item)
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

  const config = listConfig.value
  const useList = Boolean(config) && listMode.value
  if (config?.syncAttribute && useList && draftItems.value.some((item) => !(item.attrs[config.syncAttribute!.field] ?? '').trim())) {
    showFailToast(`请填写每一项的${config.fields.find((field) => field.name === config.syncAttribute!.field)?.label ?? '名称'}`)
    return
  }

  // 原有属性原样保留；表单新增但留空的字段不写回，避免给组件凭空加上空属性。
  const attrs: Record<string, string> = {}
  for (const [name, value] of Object.entries(draftAttrs.value)) {
    if (value === '' && props.attrs[name] === undefined) continue
    attrs[name] = value
  }

  let html = draftHtml.value
  if (config && useList) {
    const serialized = serializeWidgetItems(config, draftItems.value)
    html = serialized.html
    Object.assign(attrs, serialized.attrs)
  }

  emit('confirm', { attrs, html })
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

.item-card {
  @apply mb-2 rounded-xl border border-zinc-200 bg-white p-3;
}

.item-head {
  @apply mb-2 flex items-center gap-2;
}

.item-index {
  @apply rounded-md bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-white;
}

.item-title {
  @apply min-w-0 flex-1 truncate text-xs font-medium text-zinc-600;
}

.item-action {
  @apply flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 transition hover:border-zinc-400 hover:text-zinc-700 disabled:cursor-not-allowed disabled:opacity-40;
}

.item-remove {
  @apply hover:border-red-200 hover:text-red-500;
}

.add-item {
  @apply flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 text-xs font-medium text-zinc-500 transition hover:border-zinc-400 hover:text-zinc-900;
}

.batch-toggle {
  @apply flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900;
}

.batch-panel {
  @apply mb-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3;
}

.batch-guide {
  @apply mb-2 text-[11px] leading-relaxed text-zinc-400;
}

.batch-guide code {
  @apply rounded bg-white px-1 py-0.5 text-[10px] text-zinc-600 ring-1 ring-zinc-200;
}

.batch-summary {
  @apply min-w-0 flex-1 text-[11px] leading-relaxed text-zinc-500;
}

.batch-clear {
  @apply h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-medium text-zinc-500 transition hover:border-zinc-400 hover:text-zinc-900;
}

.batch-apply {
  @apply h-8 rounded-lg bg-zinc-900 px-3 text-[11px] font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-40;
}

.batch-warnings {
  @apply mt-2 space-y-0.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-700;
}
</style>
