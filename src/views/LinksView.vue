<template>
  <section class="flex h-full min-h-0 flex-col bg-[#fafafa]">
    <header class="flex h-16 shrink-0 items-center justify-between border-b border-zinc-200/70 bg-white px-4 md:px-8">
      <div class="min-w-0">
        <h1 class="truncate text-lg font-semibold tracking-tight">友情链接</h1>
        <p class="mt-0.5 truncate text-[11px] text-zinc-400">管理站点友链、分组与访客申请</p>
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        <button type="button" class="icon-button" aria-label="刷新" :disabled="loading" @click="reload">
          <RefreshCw :size="17" :class="{ 'animate-spin': loading }" />
        </button>
        <button v-if="tab === 'links'" type="button" class="primary-button" @click="openLinkEditor()">
          <Plus :size="16" /> 新建链接
        </button>
        <button v-else-if="tab === 'groups'" type="button" class="primary-button" @click="openGroupEditor()">
          <Plus :size="16" /> 新建分组
        </button>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-8 md:py-6">
      <div class="mx-auto max-w-4xl">
        <van-empty v-if="!settings.isConfigured" image-size="88" description="请先登录并配置个人访问令牌">
          <button type="button" class="mt-2 h-10 rounded-xl bg-zinc-900 px-5 text-xs font-medium text-white" @click="router.push('/login')">前往登录</button>
        </van-empty>

        <template v-else>
          <div class="mb-4 inline-flex rounded-xl bg-zinc-200/60 p-1">
            <button v-for="item in tabs" :key="item.key" type="button" class="tab-button" :class="{ 'tab-active': tab === item.key }" @click="tab = item.key">
              {{ item.label }}
              <span v-if="item.key === 'applications' && pendingCount" class="ml-1 rounded-full bg-amber-500 px-1.5 text-[10px] text-white">{{ pendingCount }}</span>
              <span v-else-if="item.key === 'links'" class="ml-1 opacity-60">{{ links.length }}</span>
              <span v-else-if="item.key === 'groups'" class="ml-1 opacity-60">{{ groups.length }}</span>
            </button>
          </div>

          <!-- 链接列表 -->
          <template v-if="tab === 'links'">
            <div class="mb-3 flex flex-wrap items-center gap-2">
              <input v-model="keyword" class="search-input flex-1" placeholder="搜索名称、描述或网址" aria-label="搜索友链" />
              <select v-model="groupFilter" class="select-input" aria-label="按分组筛选">
                <option value="">全部分组</option>
                <option v-for="group in groups" :key="group.metadata.name" :value="group.metadata.name">{{ group.spec.displayName }}</option>
              </select>
            </div>

            <div v-if="loading && !links.length" class="space-y-2">
              <van-skeleton v-for="index in 5" :key="index" class="rounded-xl border border-zinc-200 bg-white p-4" title />
            </div>
            <van-empty v-else-if="!filteredLinks.length" image-size="80" :description="keyword || groupFilter ? '没有匹配的友链' : '还没有添加友链'" />
            <div v-else class="space-y-2">
              <article v-for="link in filteredLinks" :key="link.metadata.name" class="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm transition hover:border-zinc-300">
                <div class="flex items-start gap-3">
                  <img v-if="link.spec.logo" :src="link.spec.logo" alt="" class="h-10 w-10 shrink-0 rounded-lg border border-zinc-100 object-cover" loading="lazy" />
                  <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-sm font-semibold text-zinc-500">{{ initialOf(link) }}</span>
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <h3 class="truncate text-sm font-medium text-zinc-900">{{ link.spec.displayName }}</h3>
                      <span class="badge">{{ groupNameOf(link) }}</span>
                      <span v-if="link.spec.rss?.enabled" class="badge !text-emerald-600">RSS</span>
                      <span v-if="accessStateOf(link)" class="badge" :class="accessClassOf(link)">{{ accessLabelOf(link) }}</span>
                    </div>
                    <a :href="link.spec.url" target="_blank" rel="noopener noreferrer" class="mt-0.5 block truncate text-[11px] text-zinc-400 hover:text-zinc-600">{{ link.spec.url }}</a>
                    <p v-if="link.spec.description" class="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{{ link.spec.description }}</p>
                    <p v-if="link.spec.rss?.feedUrls?.length" class="mt-1 truncate text-[10px] text-zinc-400">订阅：{{ link.spec.rss.feedUrls.join('、') }}</p>
                  </div>
                  <div class="flex shrink-0 items-center gap-0.5">
                    <a :href="link.spec.url" target="_blank" rel="noopener noreferrer" class="row-button" title="打开站点" aria-label="打开站点"><ExternalLink :size="15" /></a>
                    <button type="button" class="row-button" title="编辑" aria-label="编辑友链" @click="openLinkEditor(link)"><Pencil :size="15" /></button>
                    <button type="button" class="row-button text-red-500" title="删除" aria-label="删除友链" @click="removeLink(link)"><Trash2 :size="16" /></button>
                  </div>
                </div>
              </article>
            </div>
          </template>

          <!-- 分组管理 -->
          <template v-else-if="tab === 'groups'">
            <div v-if="loading && !groups.length" class="space-y-2">
              <van-skeleton v-for="index in 3" :key="index" class="rounded-xl border border-zinc-200 bg-white p-4" title />
            </div>
            <van-empty v-else-if="!groups.length" image-size="80" description="还没有分组，创建分组后可对友链分类展示" />
            <div v-else class="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
              <div v-for="group in groups" :key="group.metadata.name" class="flex items-center gap-3 border-b border-zinc-100 px-4 py-3 last:border-0">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500"><FolderTree :size="17" /></span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-zinc-800">{{ group.spec.displayName }}</p>
                  <p class="truncate text-[11px] text-zinc-400">排序 {{ group.spec.priority ?? 0 }} · {{ linkCountOf(group.metadata.name) }} 个链接</p>
                </div>
                <button type="button" class="row-button" title="编辑分组" aria-label="编辑分组" @click="openGroupEditor(group)"><Pencil :size="15" /></button>
                <button type="button" class="row-button text-red-500" title="删除分组" aria-label="删除分组" @click="removeGroup(group)"><Trash2 :size="16" /></button>
              </div>
            </div>
          </template>

          <!-- 友链申请 -->
          <template v-else>
            <div class="mb-3 flex items-center gap-2">
              <select v-model="applicationStatus" class="select-input" aria-label="按状态筛选友链申请" @change="loadApplications">
                <option value="">全部状态</option>
                <option v-for="(label, value) in STATUS_LABELS" :key="value" :value="value">{{ label }}</option>
              </select>
              <span class="text-[11px] text-zinc-400">访客通过站点友链申请表单提交后在这里审核</span>
            </div>

            <div v-if="loadingApplications" class="space-y-2">
              <van-skeleton v-for="index in 3" :key="index" class="rounded-xl border border-zinc-200 bg-white p-4" title />
            </div>
            <van-empty v-else-if="!applications.length" image-size="80" description="当前没有友链申请" />
            <div v-else class="space-y-2">
              <article v-for="application in applications" :key="application.metadata.name" class="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm">
                <div class="flex items-start gap-3">
                  <img v-if="application.spec.logo" :src="application.spec.logo" alt="" class="h-10 w-10 shrink-0 rounded-lg border border-zinc-100 object-cover" loading="lazy" />
                  <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-sm font-semibold text-zinc-500">{{ (application.spec.displayName || '?').slice(0, 1) }}</span>
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <h3 class="truncate text-sm font-medium text-zinc-900">{{ application.spec.displayName }}</h3>
                      <span class="badge" :class="statusClass(application.spec.status)">{{ STATUS_LABELS[application.spec.status] ?? application.spec.status }}</span>
                      <span class="badge">{{ application.spec.origin?.type === 'COMMENT' ? '评论识别' : '表单提交' }}</span>
                    </div>
                    <a :href="application.spec.url" target="_blank" rel="noopener noreferrer" class="mt-0.5 block truncate text-[11px] text-zinc-400 hover:text-zinc-600">{{ application.spec.url }}</a>
                    <p v-if="application.spec.description" class="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{{ application.spec.description }}</p>
                    <p class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-zinc-400">
                      <span>提交于 {{ formatDate(application.metadata.creationTimestamp) }}</span>
                      <span v-if="application.spec.email">邮箱：{{ application.spec.email }}</span>
                      <span v-if="application.spec.backlink">反链：{{ application.spec.backlink }}</span>
                    </p>
                  </div>
                  <div class="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    <template v-if="application.spec.status === 'PENDING'">
                      <button type="button" class="mini-button !bg-emerald-600 !text-white hover:!bg-emerald-500" @click="openApprove(application)">通过</button>
                      <button type="button" class="mini-button" @click="rejectApplication(application)">拒绝</button>
                    </template>
                    <button type="button" class="row-button text-red-500" title="删除申请" aria-label="删除申请" @click="removeApplication(application)"><Trash2 :size="16" /></button>
                  </div>
                </div>
              </article>
            </div>
          </template>

          <p v-if="error" class="mt-3 text-center text-[11px] text-red-400">{{ error }}</p>
        </template>
      </div>
    </div>

    <!-- 链接编辑 -->
    <van-popup v-model:show="showLinkEditor" position="center" round teleport="body" class="w-[min(94vw,560px)]">
      <form class="max-h-[88dvh] overflow-y-auto p-5 md:p-6" @submit.prevent="saveLink">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">{{ editingLink ? '编辑友链' : '新建友链' }}</h2>
          <button type="button" class="icon-button !h-8 !w-8" aria-label="关闭" @click="showLinkEditor = false"><X :size="17" /></button>
        </div>

        <label class="field-label mt-4" for="link-name">站点名称</label>
        <input id="link-name" v-model="form.displayName" class="text-input" placeholder="例如：Halo 官方博客" />

        <label class="field-label mt-4" for="link-url">网址</label>
        <div class="flex gap-2">
          <input id="link-url" v-model="form.url" class="text-input flex-1" placeholder="https://example.com" inputmode="url" spellcheck="false" />
          <button type="button" class="secondary-button !h-11 shrink-0" :disabled="detailLoading || !form.url.trim()" @click="autofill">
            <van-loading v-if="detailLoading" size="14" /><Sparkles v-else :size="15" /> 获取信息
          </button>
        </div>

        <label class="field-label mt-4" for="link-logo">图标地址</label>
        <input id="link-logo" v-model="form.logo" class="text-input" placeholder="https://example.com/logo.png（可选）" spellcheck="false" />

        <label class="field-label mt-4" for="link-description">描述</label>
        <textarea id="link-description" v-model="form.description" rows="2" class="text-input !h-auto resize-none py-2 leading-6" placeholder="一句话介绍对方站点（可选）" />

        <div class="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label class="field-label" for="link-group">分组</label>
            <select id="link-group" v-model="form.groupName" class="text-input bg-white">
              <option value="">未分组</option>
              <option v-for="group in groups" :key="group.metadata.name" :value="group.metadata.name">{{ group.spec.displayName }}</option>
            </select>
          </div>
          <div>
            <label class="field-label" for="link-priority">排序（越小越靠前）</label>
            <input id="link-priority" v-model.number="form.priority" type="number" min="0" class="text-input" />
          </div>
        </div>

        <label class="mt-4 flex items-center gap-2 text-xs font-medium text-zinc-600">
          <input v-model="form.rssEnabled" type="checkbox" class="h-4 w-4 accent-zinc-900" /> 抓取 RSS 订阅
        </label>
        <textarea v-if="form.rssEnabled" v-model="feedText" rows="2" class="text-input mt-2 !h-auto resize-none py-2 font-mono text-xs leading-6" placeholder="每行一个 RSS / Atom 地址" spellcheck="false" />

        <label class="field-label mt-4" for="link-backlink">反链检测页面</label>
        <input id="link-backlink" v-model="form.backlinkScanUrl" class="text-input" placeholder="https://example.com/links（可选）" spellcheck="false" />

        <p v-if="formError" class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-600">{{ formError }}</p>

        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="secondary-button" @click="showLinkEditor = false">取消</button>
          <button type="submit" class="primary-button !h-11 !px-5" :disabled="saving">
            <van-loading v-if="saving" size="15" /><Check v-else :size="16" /> 保存
          </button>
        </div>
      </form>
    </van-popup>

    <!-- 分组编辑 -->
    <van-popup v-model:show="showGroupEditor" position="center" round teleport="body" class="w-[min(92vw,420px)]">
      <form class="p-5 md:p-6" @submit.prevent="saveGroup">
        <h2 class="text-sm font-semibold">{{ editingGroup ? '编辑分组' : '新建分组' }}</h2>
        <label class="field-label mt-4" for="group-name">分组名称</label>
        <input id="group-name" v-model="groupForm.displayName" class="text-input" placeholder="例如：朋友们" />
        <label class="field-label mt-4" for="group-priority">排序（越小越靠前）</label>
        <input id="group-priority" v-model.number="groupForm.priority" type="number" min="0" class="text-input" />
        <p v-if="groupError" class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-600">{{ groupError }}</p>
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="secondary-button" @click="showGroupEditor = false">取消</button>
          <button type="submit" class="primary-button !h-11 !px-5" :disabled="saving">
            <van-loading v-if="saving" size="15" /><Check v-else :size="16" /> 保存
          </button>
        </div>
      </form>
    </van-popup>

    <!-- 通过申请 -->
    <van-popup v-model:show="showApprove" position="center" round teleport="body" class="w-[min(94vw,520px)]">
      <form class="max-h-[88dvh] overflow-y-auto p-5 md:p-6" @submit.prevent="confirmApprove">
        <h2 class="text-sm font-semibold">通过友链申请</h2>
        <p class="mt-1 text-[11px] text-zinc-400">通过后会按以下信息创建友链，可先修改后再通过。</p>
        <label class="field-label mt-4" for="approve-name">站点名称</label>
        <input id="approve-name" v-model="approveForm.displayName" class="text-input" />
        <label class="field-label mt-4" for="approve-url">网址</label>
        <input id="approve-url" v-model="approveForm.url" class="text-input" spellcheck="false" />
        <label class="field-label mt-4" for="approve-logo">图标地址</label>
        <input id="approve-logo" v-model="approveForm.logo" class="text-input" spellcheck="false" />
        <label class="field-label mt-4" for="approve-description">描述</label>
        <textarea id="approve-description" v-model="approveForm.description" rows="2" class="text-input !h-auto resize-none py-2 leading-6" />
        <label class="field-label mt-4" for="approve-group">分组</label>
        <select id="approve-group" v-model="approveForm.groupName" class="text-input bg-white">
          <option value="">未分组</option>
          <option v-for="group in groups" :key="group.metadata.name" :value="group.metadata.name">{{ group.spec.displayName }}</option>
        </select>
        <p v-if="approveError" class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-600">{{ approveError }}</p>
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="secondary-button" @click="showApprove = false">取消</button>
          <button type="submit" class="primary-button !h-11 !px-5" :disabled="saving">
            <van-loading v-if="saving" size="15" /><Check v-else :size="16" /> 通过并创建友链
          </button>
        </div>
      </form>
    </van-popup>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant'
import { Check, ExternalLink, FolderTree, Pencil, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-vue-next'
import {
  approveLinkApplication,
  createLink,
  createLinkGroup,
  deleteLink,
  deleteLinkApplication,
  deleteLinkGroup,
  fetchLinkApplications,
  fetchLinkDetail,
  fetchLinkGroups,
  fetchLinks,
  rejectLinkApplication,
  updateLink,
  updateLinkGroup,
  type HaloLink,
  type HaloLinkGroup,
  type LinkApplication,
  type LinkInput,
} from '../lib/links'
import { formatDate } from '../lib/utils'
import { useSettingsStore } from '../stores/settings'

const router = useRouter()
const settings = useSettingsStore()

type TabKey = 'links' | 'groups' | 'applications'
const tabs: { key: TabKey; label: string }[] = [
  { key: 'links', label: '链接' },
  { key: 'groups', label: '分组' },
  { key: 'applications', label: '申请' },
]

const STATUS_LABELS: Record<LinkApplication['spec']['status'], string> = {
  PENDING: '待审核',
  APPROVING: '审核中',
  APPROVED: '已通过',
  REJECTED: '已拒绝',
}

const tab = ref<TabKey>('links')
const loading = ref(false)
const loadingApplications = ref(false)
const saving = ref(false)
const error = ref('')

const links = ref<HaloLink[]>([])
const groups = ref<HaloLinkGroup[]>([])
const applications = ref<LinkApplication[]>([])
const pendingCount = ref(0)
const keyword = ref('')
const groupFilter = ref('')
const applicationStatus = ref<LinkApplication['spec']['status'] | ''>('PENDING')

const filteredLinks = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return links.value.filter((link) => {
    if (groupFilter.value && link.spec.groupName !== groupFilter.value) return false
    if (!query) return true
    return [link.spec.displayName, link.spec.description, link.spec.url]
      .some((value) => (value ?? '').toLowerCase().includes(query))
  })
})

function groupNameOf(link: HaloLink): string {
  if (!link.spec.groupName) return '未分组'
  return groups.value.find((group) => group.metadata.name === link.spec.groupName)?.spec.displayName ?? '未分组'
}

function linkCountOf(groupName: string): number {
  return links.value.filter((link) => link.spec.groupName === groupName).length
}

function initialOf(link: HaloLink): string {
  return (link.spec.displayName || '?').trim().slice(0, 1).toUpperCase()
}

function accessStateOf(link: HaloLink): string {
  return link.status?.verification?.access?.state ?? ''
}

function accessLabelOf(link: HaloLink): string {
  const state = accessStateOf(link)
  if (state === 'ACCESSIBLE') return '可访问'
  if (state === 'INACCESSIBLE') return '不可访问'
  if (state === 'CHECKING') return '检测中'
  return ''
}

function accessClassOf(link: HaloLink): string {
  const state = accessStateOf(link)
  if (state === 'ACCESSIBLE') return '!text-emerald-600'
  if (state === 'INACCESSIBLE') return '!text-red-500'
  return '!text-zinc-400'
}

function statusClass(status: LinkApplication['spec']['status']): string {
  if (status === 'APPROVED') return '!text-emerald-600'
  if (status === 'REJECTED') return '!text-red-500'
  if (status === 'APPROVING') return '!text-sky-600'
  return '!text-amber-600'
}

async function loadAll(): Promise<void> {
  if (!settings.isConfigured) return
  loading.value = true
  error.value = ''
  try {
    const [linkList, groupList] = await Promise.all([
      fetchLinks(settings.config),
      fetchLinkGroups(settings.config),
    ])
    links.value = linkList
    groups.value = groupList
    void loadPendingCount()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '友链加载失败'
  } finally {
    loading.value = false
  }
}

async function loadPendingCount(): Promise<void> {
  try {
    pendingCount.value = (await fetchLinkApplications(settings.config, 'PENDING')).length
  } catch {
    pendingCount.value = 0
  }
}

async function loadApplications(): Promise<void> {
  if (!settings.isConfigured) return
  loadingApplications.value = true
  error.value = ''
  try {
    applications.value = await fetchLinkApplications(settings.config, applicationStatus.value || undefined)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '申请列表加载失败'
  } finally {
    loadingApplications.value = false
  }
}

function reload(): void {
  void loadAll()
  if (tab.value === 'applications') void loadApplications()
}

// --- 链接编辑 ---
const showLinkEditor = ref(false)
const editingLink = ref<HaloLink | null>(null)
const formError = ref('')
const detailLoading = ref(false)
const feedText = ref('')
const form = reactive<LinkInput>({
  displayName: '',
  url: '',
  logo: '',
  description: '',
  groupName: '',
  priority: 0,
  rssEnabled: false,
  feedUrls: [],
  backlinkScanUrl: '',
})

function openLinkEditor(link?: HaloLink): void {
  editingLink.value = link ?? null
  formError.value = ''
  form.displayName = link?.spec.displayName ?? ''
  form.url = link?.spec.url ?? ''
  form.logo = typeof link?.spec.logo === 'string' ? link.spec.logo : ''
  form.description = typeof link?.spec.description === 'string' ? link.spec.description : ''
  form.groupName = typeof link?.spec.groupName === 'string' ? link.spec.groupName : ''
  form.priority = typeof link?.spec.priority === 'number' ? link.spec.priority : links.value.length
  form.rssEnabled = Boolean(link?.spec.rss?.enabled)
  form.backlinkScanUrl = typeof link?.spec.verification?.backlinkScanUrl === 'string'
    ? link.spec.verification.backlinkScanUrl
    : ''
  feedText.value = (link?.spec.rss?.feedUrls ?? []).join('\n')
  form.feedUrls = []
  showLinkEditor.value = true
}

async function autofill(): Promise<void> {
  const url = form.url.trim()
  if (!url) return
  detailLoading.value = true
  try {
    const detail = await fetchLinkDetail(settings.config, url)
    if (!form.displayName.trim()) form.displayName = detail.title ?? ''
    if (!form.logo.trim()) form.logo = detail.icon ?? ''
    if (!form.description.trim()) form.description = detail.description ?? ''
    showSuccessToast('已获取站点信息')
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '获取站点信息失败')
  } finally {
    detailLoading.value = false
  }
}

async function saveLink(): Promise<void> {
  formError.value = ''
  const displayName = form.displayName.trim()
  const url = form.url.trim()
  if (!displayName) {
    formError.value = '请填写站点名称'
    return
  }
  if (!/^https?:\/\/\S+$/i.test(url)) {
    formError.value = '网址需以 http:// 或 https:// 开头'
    return
  }
  const feedUrls = feedText.value.split(/[\n,，]/).map((value) => value.trim()).filter(Boolean)
  if (feedUrls.some((value) => !/^https?:\/\/\S+$/i.test(value))) {
    formError.value = 'RSS 地址需以 http:// 或 https:// 开头'
    return
  }
  const input: LinkInput = {
    ...form,
    displayName,
    url,
    feedUrls,
  }
  saving.value = true
  try {
    if (editingLink.value) {
      const updated = await updateLink(settings.config, editingLink.value, input)
      links.value = links.value.map((item) => (
        item.metadata.name === updated.metadata.name ? updated : item
      ))
      showSuccessToast('已保存')
    } else {
      const created = await createLink(settings.config, input)
      links.value = [created, ...links.value]
      showSuccessToast('创建成功')
    }
    showLinkEditor.value = false
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function removeLink(link: HaloLink): Promise<void> {
  try {
    await showConfirmDialog({
      title: '删除友链？',
      message: `将删除「${link.spec.displayName}」，不会影响对方站点。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#dc2626',
    })
    await deleteLink(settings.config, link.metadata.name)
    links.value = links.value.filter((item) => item.metadata.name !== link.metadata.name)
    showSuccessToast('已删除')
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message)
  }
}

// --- 分组编辑 ---
const showGroupEditor = ref(false)
const editingGroup = ref<HaloLinkGroup | null>(null)
const groupError = ref('')
const groupForm = reactive({ displayName: '', priority: 0 })

function openGroupEditor(group?: HaloLinkGroup): void {
  editingGroup.value = group ?? null
  groupError.value = ''
  groupForm.displayName = group?.spec.displayName ?? ''
  groupForm.priority = typeof group?.spec.priority === 'number' ? group.spec.priority : groups.value.length
  showGroupEditor.value = true
}

async function saveGroup(): Promise<void> {
  groupError.value = ''
  const displayName = groupForm.displayName.trim()
  if (!displayName) {
    groupError.value = '请填写分组名称'
    return
  }
  saving.value = true
  try {
    if (editingGroup.value) {
      const updated = await updateLinkGroup(settings.config, editingGroup.value, displayName, groupForm.priority)
      groups.value = groups.value.map((item) => (
        item.metadata.name === updated.metadata.name ? updated : item
      ))
      showSuccessToast('已保存')
    } else {
      const created = await createLinkGroup(settings.config, displayName, groupForm.priority)
      groups.value = [...groups.value, created]
      showSuccessToast('创建成功')
    }
    showGroupEditor.value = false
  } catch (err) {
    groupError.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function removeGroup(group: HaloLinkGroup): Promise<void> {
  const count = linkCountOf(group.metadata.name)
  try {
    await showConfirmDialog({
      title: '删除分组？',
      message: count
        ? `「${group.spec.displayName}」下有 ${count} 个链接，删除分组后这些链接会变为未分组，不会被删除。`
        : `将删除分组「${group.spec.displayName}」。`,
      confirmButtonText: '删除',
      confirmButtonColor: '#dc2626',
    })
    await deleteLinkGroup(settings.config, group.metadata.name)
    groups.value = groups.value.filter((item) => item.metadata.name !== group.metadata.name)
    if (groupFilter.value === group.metadata.name) groupFilter.value = ''
    showSuccessToast('已删除')
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message)
  }
}

// --- 友链申请 ---
const showApprove = ref(false)
const approvingApplication = ref<LinkApplication | null>(null)
const approveError = ref('')
const approveForm = reactive({
  displayName: '',
  url: '',
  logo: '',
  description: '',
  groupName: '',
  backlink: '',
  feedUrls: [] as string[],
})

function openApprove(application: LinkApplication): void {
  approvingApplication.value = application
  approveError.value = ''
  approveForm.displayName = application.spec.displayName ?? ''
  approveForm.url = application.spec.url ?? ''
  approveForm.logo = application.spec.logo ?? ''
  approveForm.description = application.spec.description ?? ''
  approveForm.groupName = groups.value[0]?.metadata.name ?? ''
  approveForm.backlink = application.spec.backlink ?? ''
  approveForm.feedUrls = application.spec.feedUrls ?? []
  showApprove.value = true
}

async function confirmApprove(): Promise<void> {
  const application = approvingApplication.value
  if (!application) return
  approveError.value = ''
  if (!approveForm.displayName.trim() || !/^https?:\/\/\S+$/i.test(approveForm.url.trim())) {
    approveError.value = '请填写站点名称与有效的网址'
    return
  }
  saving.value = true
  try {
    const created = await approveLinkApplication(settings.config, application.metadata.name, {
      displayName: approveForm.displayName.trim(),
      url: approveForm.url.trim(),
      logo: approveForm.logo.trim(),
      description: approveForm.description.trim(),
      groupName: approveForm.groupName || undefined,
      backlink: approveForm.backlink.trim() || undefined,
      feedUrls: approveForm.feedUrls,
    })
    links.value = [created, ...links.value.filter((item) => item.metadata.name !== created.metadata.name)]
    if (applicationStatus.value === 'PENDING') {
      applications.value = applications.value.filter((item) => item.metadata.name !== application.metadata.name)
    } else {
      application.spec.status = 'APPROVED'
    }
    pendingCount.value = Math.max(0, pendingCount.value - 1)
    showApprove.value = false
    showSuccessToast('已通过申请并创建友链')
  } catch (err) {
    approveError.value = err instanceof Error ? err.message : '审核失败'
  } finally {
    saving.value = false
  }
}

async function rejectApplication(application: LinkApplication): Promise<void> {
  try {
    await showConfirmDialog({
      title: '拒绝该友链申请？',
      message: `将拒绝「${application.spec.displayName}」的申请，访客可重新提交。`,
      confirmButtonText: '拒绝',
      confirmButtonColor: '#dc2626',
    })
    await rejectLinkApplication(settings.config, application.metadata.name)
    if (applicationStatus.value === 'PENDING') {
      applications.value = applications.value.filter((item) => item.metadata.name !== application.metadata.name)
    } else {
      application.spec.status = 'REJECTED'
    }
    pendingCount.value = Math.max(0, pendingCount.value - 1)
    showSuccessToast('已拒绝该申请')
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message)
  }
}

async function removeApplication(application: LinkApplication): Promise<void> {
  try {
    await showConfirmDialog({
      title: '删除申请记录？',
      message: '删除后不可恢复，已创建的友链不会受影响。',
      confirmButtonText: '删除',
      confirmButtonColor: '#dc2626',
    })
    await deleteLinkApplication(settings.config, application.metadata.name)
    applications.value = applications.value.filter((item) => item.metadata.name !== application.metadata.name)
    if (application.spec.status === 'PENDING') pendingCount.value = Math.max(0, pendingCount.value - 1)
    showSuccessToast('已删除')
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message)
  }
}

watch(tab, (value) => {
  if (value === 'applications') void loadApplications()
})

onMounted(loadAll)
</script>

<style scoped>
.icon-button {
  @apply flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40;
}
.tab-button {
  @apply flex h-9 min-w-24 items-center justify-center rounded-[10px] px-3 text-xs font-medium text-zinc-500 transition;
}
.tab-active {
  @apply bg-white text-zinc-900 shadow-sm;
}
.primary-button {
  @apply flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-40;
}
.secondary-button {
  @apply flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-40;
}
.field-label {
  @apply mb-2 block text-xs font-medium text-zinc-600;
}
.text-input {
  @apply h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-800 outline-none transition placeholder:text-zinc-300 focus:border-zinc-500 focus:bg-white;
}
.search-input {
  @apply h-10 min-w-0 rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-700 outline-none transition placeholder:text-zinc-300 focus:border-zinc-400;
}
.select-input {
  @apply h-10 shrink-0 rounded-xl border border-zinc-200 bg-white px-3 text-xs text-zinc-600 outline-none transition focus:border-zinc-400;
}
.badge {
  @apply rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500;
}
.row-button {
  @apply flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700;
}
.mini-button {
  @apply h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50;
}
</style>
