<template>
  <RouterView v-if="isLoginPage" />
  <div v-else class="flex h-dvh w-full overflow-hidden bg-white md:bg-[#f7f7f8]">
    <aside class="hidden w-[236px] shrink-0 flex-col border-r border-zinc-200/80 bg-[#fafafa] px-4 py-6 md:flex">
      <RouterLink :to="{ name: 'home' }" class="mb-8 flex items-center gap-3 px-2">
        <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-sm">
          <PenLine :size="20" stroke-width="1.8" />
        </span>
        <span>
          <span class="block text-[15px] font-semibold tracking-tight">HaloQuill</span>
          <span class="block text-[11px] uppercase tracking-[0.2em] text-zinc-400">Writing Desk</span>
        </span>
      </RouterLink>

      <button
        type="button"
        class="mb-6 flex h-11 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-zinc-700 active:scale-[0.98]"
        @click="newDraft"
      >
        <Plus :size="18" />
        新建文章
      </button>

      <nav class="space-y-1" aria-label="主导航">
        <RouterLink
          v-for="item in navigation"
          :key="item.name"
          :to="{ name: item.name }"
          class="nav-link"
          active-class="!bg-zinc-200/70 !font-medium !text-zinc-900"
        >
          <component :is="item.icon" :size="19" stroke-width="1.8" />
          {{ item.label }}
        </RouterLink>
      </nav>
    </aside>

    <main class="h-dvh min-w-0 flex-1 overflow-hidden md:pb-0" :class="isEditor ? '' : 'pb-[calc(3.75rem+env(safe-area-inset-bottom))]'">
      <RouterView v-slot="{ Component }">
        <Transition name="page" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>

    <!-- 「更多」二级菜单遮罩 -->
    <Transition name="fade">
      <div
        v-if="moreOpen && !isEditor"
        class="fixed inset-0 z-30 bg-black/20 md:hidden"
        @click="moreOpen = false"
      />
    </Transition>

    <!-- 「更多」二级菜单面板 -->
    <Transition name="sheet-up">
      <div
        v-if="moreOpen && !isEditor"
        class="fixed inset-x-3 bottom-[calc(3.75rem+env(safe-area-inset-bottom)+0.5rem)] z-30 grid grid-cols-3 gap-1 rounded-2xl border border-zinc-200/80 bg-white/95 p-2 shadow-xl backdrop-blur-xl md:hidden"
      >
        <RouterLink
          v-for="item in moreItems"
          :key="item.name"
          :to="{ name: item.name }"
          class="flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-zinc-500 transition active:bg-zinc-100"
          active-class="!bg-zinc-100 !text-zinc-900"
          @click="moreOpen = false"
        >
          <component :is="item.icon" :size="20" stroke-width="1.8" />
          <span class="text-[11px] font-medium">{{ item.label }}</span>
        </RouterLink>
      </div>
    </Transition>

    <nav
      v-show="!isEditor"
      class="safe-bottom fixed inset-x-0 bottom-0 z-40 flex h-[calc(3.75rem+env(safe-area-inset-bottom))] items-start justify-around border-t border-zinc-200/80 bg-white/95 px-1 pt-1.5 backdrop-blur-xl md:hidden"
      aria-label="主导航"
    >
      <template v-for="entry in mobileNavigation" :key="entry.kind === 'more' ? 'more' : entry.name">
        <button
          v-if="entry.kind === 'more'"
          type="button"
          class="flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl transition active:bg-zinc-100"
          :class="moreOpen ? 'text-zinc-900' : 'text-zinc-400'"
          :aria-expanded="moreOpen"
          aria-label="更多菜单"
          @click="moreOpen = !moreOpen"
        >
          <LayoutGrid :size="20" stroke-width="1.8" />
          <span class="flex items-center gap-0.5 text-[10px] font-medium">
            更多
            <ChevronUp :size="10" :class="moreOpen ? 'rotate-180' : ''" />
          </span>
        </button>
        <RouterLink
          v-else
          :to="{ name: entry.name }"
          class="flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-zinc-400 transition active:bg-zinc-100"
          active-class="!text-zinc-900"
        >
          <component :is="entry.icon" :size="20" stroke-width="1.8" />
          <span class="text-[10px] font-medium">{{ entry.label }}</span>
        </RouterLink>
      </template>
    </nav>
  </div>

  <PatDialog v-model:show="patVisible" />
  <!-- 启动时如有新版本会弹一次提示（同一版本只提示一次） -->
  <UpdatePrompt />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { showConfirmDialog, showFailToast, showSuccessToast, showToast } from 'vant'
import { ChevronUp, Files, House, Images, LayoutGrid, Link2, MessageSquare, PenLine, Plus, Rss, Settings, Zap } from 'lucide-vue-next'
import PatDialog from './components/PatDialog.vue'
import UpdatePrompt from './components/UpdatePrompt.vue'
import { useAuthStore } from './stores/auth'
import { useDraftStore } from './stores/drafts'
import { useFeedStore } from './stores/linkFeed'
import { useLinksStore } from './stores/links'
import { useMomentsStore } from './stores/moments'
import { useSettingsStore } from './stores/settings'
import { dialogConfirmColor } from './stores/theme'
import { hasDraftContent } from './lib/utils'
import { isUploading } from './lib/uploadState'
import {
  armPushIfEnabled,
  enablePush,
  hasPushPrompted,
  isLocallyEnabled,
  isPushSupported,
  markPushPrompted,
  notificationPermission,
  onNavigateRequest,
  onPushError,
  onPushMessage,
  readAccountFingerprint,
  readAccountSiteUrl,
  type PushCredentials,
} from './lib/push'
import { isRunningAsPwa } from './lib/pwaInstall'
import { startForegroundCommentAlerts, type CommentAlert } from './lib/foregroundAlerts'

interface NavItem {
  name: string
  label: string
  icon: unknown
}

const baseNavigation: NavItem[] = [
  { name: 'home', label: '首页', icon: House },
  { name: 'drafts', label: '文章', icon: Files },
  { name: 'comments', label: '评论', icon: MessageSquare },
  { name: 'attachments', label: '附件库', icon: Images },
  { name: 'settings', label: '设置', icon: Settings },
]

const route = useRoute()
const router = useRouter()
const draftsStore = useDraftStore()
const auth = useAuthStore()
const momentsStore = useMomentsStore()
const feedStore = useFeedStore()
const linksStore = useLinksStore()
const settings = useSettingsStore()
let offPushMessage: (() => void) | null = null
let offPushError: (() => void) | null = null
let offNavigateRequest: (() => void) | null = null
let stopForegroundAlerts: (() => void) | null = null
// 回到前台时按此间隔重新登记推送订阅，避免服务器数据被清空后推送永久失效。
const PUSH_REARM_INTERVAL_MS = 30 * 60 * 1000
let lastArmAt = 0
// 「瞬间」「订阅」是可选插件，未安装或未启用时不出现该菜单。
const navigation = computed<NavItem[]>(() => {
  const items = [...baseNavigation]
  const insert: NavItem[] = []
  if (momentsStore.supported) insert.push({ name: 'moments', label: '瞬间', icon: Zap })
  if (feedStore.supported) insert.push({ name: 'subscriptions', label: '订阅', icon: Rss })
  if (linksStore.supported) insert.push({ name: 'links', label: '友情链接', icon: Link2 })
  if (insert.length) items.splice(2, 0, ...insert)
  return items
})

type MobileNavEntry =
  | { kind: 'route'; name: string; label: string; icon: unknown }
  | { kind: 'more' }

/**
 * 移动端底部导航固定顺序：首页、文章、更多、瞬间、订阅。
 * 「更多」展开二级菜单承载其余入口（评论、附件库、设置），避免选项过多挤压。
 * 瞬间/订阅按插件可用性出现，缺失时自动收窄，更多始终居中。
 */
const mobileNavigation = computed<MobileNavEntry[]>(() => {
  const items: MobileNavEntry[] = [
    { kind: 'route', name: 'home', label: '首页', icon: House },
    { kind: 'route', name: 'drafts', label: '文章', icon: Files },
    { kind: 'more' },
  ]
  if (momentsStore.supported) {
    items.push({ kind: 'route', name: 'moments', label: '瞬间', icon: Zap })
  }
  if (feedStore.supported) {
    items.push({ kind: 'route', name: 'subscriptions', label: '订阅', icon: Rss })
  }
  return items
})

/** 「更多」二级菜单中的入口。 */
const moreItems = computed<NavItem[]>(() => {
  const items: NavItem[] = []
  if (linksStore.supported) items.push({ name: 'links', label: '友情链接', icon: Link2 })
  items.push(
    { name: 'comments', label: '评论', icon: MessageSquare },
    { name: 'attachments', label: '附件库', icon: Images },
    { name: 'settings', label: '设置', icon: Settings },
  )
  return items
})

const moreOpen = ref(false)
watch(
  () => route.name,
  () => {
    moreOpen.value = false
  },
)

const patVisible = ref(false)
const isLoginPage = computed(() => route.name === 'login')
/** 编辑器页面沉浸式写作：移动端隐藏底部导航栏，让出全屏空间给正文与工具栏。 */
const isEditor = computed(() => route.name === 'editor')

async function newDraft() {
  await draftsStore.persistCurrent()
  const draft = await draftsStore.createDraft()
  await router.push({ name: 'editor', query: { id: draft.id } })
}

async function retryPendingSync() {
  await draftsStore.retryFailed()
  // 网络恢复后重新检测可选插件，避免启动时离线导致菜单一直缺失。
  void momentsStore.detect(true)
  void feedStore.detect(true)
  void linksStore.detect(true)
}

/**
 * 浏览器重新获得焦点或标签页重新可见时，自动从 Halo 拉一次最新内容，
 * 这样在其它设备/网页端改完草稿，切回来就能看到，不用手动刷新。
 */
function refreshFromRemote(): void {
  if (!auth.loggedIn) return
  void draftsStore.syncFromRemote()
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    refreshFromRemote()
    rearmPushOnVisible()
  }
}

/**
 * 重新登记本机推送订阅：
 * 服务器数据被重置、订阅端点被浏览器轮换、令牌更换后都能自动恢复，无需用户重新开关。
 */
function rearmPushOnVisible(): void {
  if (!auth.loggedIn || !isLocallyEnabled() || !isPushSupported()) return
  if (notificationPermission() !== 'granted') return
  const token = settings.config.token
  if (!token) return
  if (Date.now() - lastArmAt < PUSH_REARM_INTERVAL_MS) return
  lastArmAt = Date.now()
  void armPushIfEnabled({
    fingerprint: readAccountFingerprint(),
    siteUrl: readAccountSiteUrl(),
    token,
    username: auth.username,
  })
}

watch(
  () => auth.needsToken,
  (needs) => { patVisible.value = needs },
  { immediate: true },
)

watch(
  () => auth.loggedIn,
  async (loggedIn) => {
    if (!loggedIn) return
    await draftsStore.initialize()
    void momentsStore.detect()
    void feedStore.detect()
    void linksStore.detect()
    window.addEventListener('online', retryPendingSync)
    window.addEventListener('focus', refreshFromRemote)
    document.addEventListener('visibilitychange', onVisibilityChange)

    const recoverable = draftsStore.drafts.find(
      (draft) => ['local', 'error'].includes(draft.syncStatus) && hasDraftContent(draft.title, draft.html),
    )
    if (!recoverable || sessionStorage.getItem('halo-writer-recovery-prompted')) return

    sessionStorage.setItem('halo-writer-recovery-prompted', 'true')
    try {
      await showConfirmDialog({
        title: '恢复未同步草稿？',
        message: `检测到《${recoverable.title || '无标题文章'}》有尚未同步的本地修改。`,
        confirmButtonText: '恢复写作',
        cancelButtonText: '暂不恢复',
        confirmButtonColor: dialogConfirmColor(),
      })
      await draftsStore.openDraft(recoverable.id)
      await router.push({ name: 'editor', query: { id: recoverable.id } })
    } catch {
      // 草稿仍保留在草稿箱，用户可随时恢复。
    }
  },
  { immediate: true },
)

/** 未开启离线推送时的前台提醒：始终发系统通知，同时给应用内 Toast。 */
function handleForegroundAlert(alert: CommentAlert): void {
  showToast({
    message: alert.body ? `${alert.title}：${alert.body}` : alert.title,
    position: 'top',
    duration: 4000,
  })
  if (notificationPermission() !== 'granted') return
  try {
    const notification = new Notification(alert.title, {
      body: alert.body,
      tag: alert.tag,
      icon: '/pwa-icon.svg',
    })
    notification.onclick = () => {
      window.focus()
      notification.close()
      if (route.path !== '/comments') void router.push('/comments').catch(() => undefined)
    }
  } catch {
    // 系统通知不可用时仍保留应用内提示。
  }
}

/** 安装为 PWA 后首次访问只询问一次，暂不开启也不会在今后反复弹窗。 */
async function offerPushOnce(creds: PushCredentials): Promise<void> {
  if (!isRunningAsPwa() || !isPushSupported() || isLocallyEnabled() || hasPushPrompted()) return
  if (notificationPermission() === 'denied') return
  markPushPrompted()
  try {
    await showConfirmDialog({
      title: '开启离线消息推送？',
      message: '开启后，即使 HaloQuill 关闭或设备离线，也能收到新评论与回复通知。Halo 令牌会加密上传到服务器，仅用于只读查询评论。本次选择后不再主动提醒。',
      confirmButtonText: '开启推送',
      cancelButtonText: '暂不开启',
      confirmButtonColor: dialogConfirmColor(),
    })
  } catch {
    return
  }
  try {
    await enablePush(creds)
    showSuccessToast('消息推送已开启')
  } catch (error) {
    showFailToast({
      message: error instanceof Error ? error.message : '消息推送开启失败',
      duration: 5000,
    })
  }
}

/**
 * 登录且令牌就绪后，若本机曾开启推送则自动续订一次，
 * 保证服务器持有有效端点与最新令牌（端点可能过期、令牌可能已更换）。
 */
watch(
  () => [auth.loggedIn, settings.config.token] as const,
  ([loggedIn, token]) => {
    stopForegroundAlerts?.()
    stopForegroundAlerts = null
    if (!loggedIn || !token) return
    const creds = {
      fingerprint: readAccountFingerprint(),
      siteUrl: readAccountSiteUrl(),
      token,
      username: auth.username,
    }
    if (isLocallyEnabled()) {
      void armPushIfEnabled(creds)
      lastArmAt = Date.now()
    } else {
      void offerPushOnce(creds)
      // 没有离线推送时（普通标签页、或本机推送被系统禁用），页面打开期间由前台轮询补充提醒。
      // 已成功开启 Web Push 的设备仍由 SW 转发提示，避免同一消息重复提醒。
      stopForegroundAlerts = startForegroundCommentAlerts(
        { ...settings.config, siteUrl: creds.siteUrl, token },
        handleForegroundAlert,
        undefined,
        auth.username,
      )
    }
  },
  { immediate: true },
)

/**
 * 关闭/刷新标签页时若仍有上传，交给浏览器弹出原生确认框，
 * 避免用户误关页面导致上传中断。
 */
function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (!isUploading.value) return
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  // 页面打开时收到推送：用应用内轻提示代替系统通知，避免重复打扰。
  offPushMessage = onPushMessage((message) => {
    const text = message.body ? `${message.title}：${message.body}` : message.title
    showToast({ message: text, position: 'top', duration: 4000 })
  })
  // 点击系统通知时，若页面已打开则跳转到对应路由。
  offNavigateRequest = onNavigateRequest((path) => {
    if (route.path !== path) void router.push(path).catch(() => undefined)
  })
  // 系统通知被拦截（Android 单独关闭了应用通知权限）时明确告知用户。
  offPushError = onPushError((message) => {
    showFailToast({
      message: `系统通知未能显示：${message.message || '未知原因'}。请在系统设置中允许 Chrome / HaloQuill 发送通知。`,
      duration: 6000,
    })
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  window.removeEventListener('online', retryPendingSync)
  window.removeEventListener('focus', refreshFromRemote)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  offPushMessage?.()
  offPushError?.()
  offNavigateRequest?.()
  stopForegroundAlerts?.()
})
</script>

<style scoped>
.page-enter-active,
.page-leave-active {
  transition: opacity 120ms ease;
}
.page-enter-from,
.page-leave-to {
  opacity: 0;
}
.nav-link {
  @apply flex h-11 items-center gap-3 rounded-xl px-3 text-sm text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 160ms ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.sheet-up-enter-active,
.sheet-up-leave-active {
  transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease;
}
.sheet-up-enter-from,
.sheet-up-leave-to {
  opacity: 0;
  transform: translateY(12px);
}
</style>
