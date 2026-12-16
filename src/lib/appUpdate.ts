/**
 * 应用更新：服务器上出现新的构建时自动切到新版本。
 *
 * 判定依据是构建号（页面注入的 __APP_BUILD_ID__ 与 /version.json 的 buildId 比对），
 * 而不是「是否存在等待中的 Service Worker」：SW 可能长期停在 waiting 状态，
 * 旧实现据此刷新页面，刷新后又看到同一个 waiting SW，于是不断刷新。
 *
 * 防循环约定：
 * - 刷新前写入 sessionStorage 标记，刷新后构建号没变即记为失败，不会立刻无限重试；
 * - 自动刷新有次数与时间窗口限制（见 appUpdatePolicy），用尽后只提示用户手动处理；
 * - 正在上传或刚输入过内容时不刷新。
 */
import { registerSW } from 'virtual:pwa-register'
import { showToast } from 'vant'
import { reactive, readonly } from 'vue'
import { activeUploadCount } from './uploadState'
import {
  attemptCount,
  canAutoRefresh,
  isAutoRefreshBlocked,
  markAutoRefreshAttempt,
  markAutoRefreshBlocked,
  markAutoRefreshFailure,
  markAutoRefreshSuccess,
  parseAutoRefreshState,
  shouldGiveUpAutoRefresh,
  type AutoRefreshState,
} from './appUpdatePolicy'

/** 后台轮询间隔：部署后最迟约 15 分钟被发现，切回前台时会额外提前检查。 */
const CHECK_INTERVAL_MS = 15 * 60 * 1000
/** 前台聚焦 / 恢复可见时最多每 30 秒请求一次 version.json。 */
const RESUME_CHECK_GAP_MS = 30 * 1000
/** 有新版本但当前不方便刷新时，每 4 秒确认一次是否可以刷新。 */
const IDLE_POLL_MS = 4000
/** 停止输入超过这个时间就认为可以安全刷新（草稿自动保存约 1.2 秒完成）。 */
const EDIT_IDLE_MS = 15 * 1000
/** 让等待中的 SW 接管的最长等待，超时直接刷新页面。 */
const SW_HANDOFF_TIMEOUT_MS = 5000

/** 跨刷新保留的自动刷新计数（localStorage）。 */
const STATE_KEY = 'haloquill:auto-refresh-state'
/** 刷新前写入、刷新后消费的标记（sessionStorage）。 */
const REFRESH_MARKER_KEY = 'haloquill:refresh-marker'
/** 动态 import 失败后已刷新过一次的标记（sessionStorage）。 */
const CHUNK_RELOAD_KEY = 'haloquill:chunk-reload'
/** 应用正常运行这么久后清除上面的标记，后续部署出问题时仍能自动恢复。 */
const CHUNK_RELOAD_RESET_MS = 60 * 1000

interface RefreshMarker {
  /** 刷新前页面所在的构建号。 */
  from: string
  /** 期望切换到的构建号。 */
  to: string
  at: number
}

/** 供界面展示的更新状态。 */
const uiState = reactive({
  /** 服务器上确实存在不同的构建。 */
  available: false,
  /** 自动刷新被判定为无效，需要用户手动处理。 */
  blocked: false,
  /** 正在执行刷新。 */
  applying: false,
  /** 服务器上的构建号。 */
  buildId: '',
})

/** 界面可读的更新状态（只读，避免外部改写内部流程）。 */
export const appUpdateState = readonly(uiState)

let initialized = false
let registration: ServiceWorkerRegistration | null = null
let pendingBuildId: string | null = null
let checking = false
let refreshing = false
let reloading = false
let lastCheckAt = 0
let lastInputAt = 0
let idleTimer: number | null = null
let busyNoticeShown = false
let giveUpNotified = false

/** 焦点是否停在可输入的地方。 */
function isEditing(): boolean {
  const element = document.activeElement as HTMLElement | null
  if (!element) return false
  return element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName)
}

/** 正在上传，或用户刚刚还在输入：先不刷新。 */
function isBusy(): boolean {
  if (activeUploadCount.value > 0) return true
  return isEditing() && Date.now() - lastInputAt < EDIT_IDLE_MS
}

function noteInput(): void {
  lastInputAt = Date.now()
}

function readStoredState(): AutoRefreshState {
  try {
    return parseAutoRefreshState(localStorage.getItem(STATE_KEY))
  } catch {
    return parseAutoRefreshState(null)
  }
}

function writeStoredState(state: AutoRefreshState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
  } catch {
    // 隐私模式或存储被禁用时写不进去，只影响计数，不影响更新检测。
  }
}

function readMarker(): RefreshMarker | null {
  try {
    const raw = sessionStorage.getItem(REFRESH_MARKER_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<RefreshMarker>
    if (typeof data.from !== 'string' || typeof data.to !== 'string') return null
    return { from: data.from, to: data.to, at: typeof data.at === 'number' ? data.at : 0 }
  } catch {
    return null
  }
}

function writeMarker(from: string, to: string): void {
  try {
    sessionStorage.setItem(REFRESH_MARKER_KEY, JSON.stringify({ from, to, at: Date.now() } satisfies RefreshMarker))
  } catch {
    // 标记写不进去时仍有次数与时间窗口限制兜底，不会形成刷新循环。
  }
}

function clearMarker(): void {
  try {
    sessionStorage.removeItem(REFRESH_MARKER_KEY)
  } catch {
    // ignore
  }
}

function stopIdlePoll(): void {
  if (idleTimer === null) return
  window.clearInterval(idleTimer)
  idleTimer = null
}

function startIdlePoll(): void {
  if (idleTimer !== null) return
  idleTimer = window.setInterval(evaluate, IDLE_POLL_MS)
}

/** 只刷新一次：控制器切换、兜底定时器、手动操作可能同时触发。 */
function reloadPage(): void {
  if (reloading) return
  reloading = true
  window.location.reload()
}

/** 唤醒等待中的 SW；没有等待中的 SW 时交给兜底刷新。 */
async function activateWaitingServiceWorker(): Promise<void> {
  try {
    await registration?.update()
    registration?.waiting?.postMessage({ type: 'SKIP_WAITING' })
  } catch {
    // 网络异常时继续走兜底刷新。
  }
}

/**
 * 第二次尝试前清掉 SW 与预缓存产物。
 * 上一轮刷新后构建号仍未变化，说明旧 SW 或旧产物卡住了，此时只能让浏览器重新从网络取。
 */
async function resetClientCaches(): Promise<void> {
  if (!navigator.onLine) return
  try {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.map((item) => item.unregister()))
  } catch {
    // 取消失败时继续尝试清理缓存。
  }
  try {
    const keys = await caches.keys()
    await Promise.all(
      keys.filter((key) => key.startsWith('workbox-precache')).map((key) => caches.delete(key)),
    )
  } catch {
    // ignore
  }
}

/** 自动刷新次数用尽：只提示一次，之后不再自动刷新该构建。 */
function giveUp(target: string, stored: AutoRefreshState): void {
  writeStoredState(markAutoRefreshBlocked(stored, target, Date.now()))
  uiState.blocked = true
  stopIdlePoll()
  if (giveUpNotified) return
  giveUpNotified = true
  showToast({
    message: '新版本已发布，但自动更新没有生效。请关闭应用后重新打开，或到「设置 - 版本信息」手动刷新。',
    duration: 6000,
  })
}

/** 执行一次自动刷新（含次数校验）。 */
function applyUpdate(): void {
  if (refreshing) return
  const target = pendingBuildId
  if (!target) return
  const now = Date.now()
  const stored = readStoredState()
  if (!canAutoRefresh(stored, target, now)) {
    giveUp(target, stored)
    return
  }
  const previousAttempts = attemptCount(stored, now)
  writeStoredState(markAutoRefreshAttempt(stored, target, now))
  writeMarker(__APP_BUILD_ID__, target)
  refreshing = true
  uiState.applying = true
  stopIdlePoll()
  if (previousAttempts >= 1) {
    // 上一次刷新没切到新构建：清掉旧 SW 与预缓存后强制刷新。
    void resetClientCaches().finally(reloadPage)
    return
  }
  // 常规路径：让新 SW 接管（接管后页面会自行刷新），并保留兜底刷新。
  window.setTimeout(reloadPage, SW_HANDOFF_TIMEOUT_MS)
  void activateWaitingServiceWorker()
}

/** 根据当前状态决定是刷新、等待还是放弃。 */
function evaluate(): void {
  if (!pendingBuildId || refreshing) return
  const now = Date.now()
  const stored = readStoredState()
  if (shouldGiveUpAutoRefresh(stored, pendingBuildId, now)) {
    giveUp(pendingBuildId, stored)
    return
  }
  if (isBusy()) {
    if (!busyNoticeShown) {
      busyNoticeShown = true
      showToast({ message: '新版本已准备好，停止输入后会自动刷新', duration: 4000 })
    }
    startIdlePoll()
    return
  }
  if (!canAutoRefresh(stored, pendingBuildId, now)) {
    // 还在两次尝试的最小间隔内：稍后再判断。
    startIdlePoll()
    return
  }
  applyUpdate()
}

/** 读取服务器构建号；旧版本服务端没有 version.json 时返回 null。 */
async function fetchServerBuildId(): Promise<string | null> {
  const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
  if (!response.ok) return null
  const data = (await response.json()) as { buildId?: unknown }
  return typeof data.buildId === 'string' && data.buildId ? data.buildId : null
}

function handleServerBuild(serverBuildId: string | null): void {
  // 拿不到构建号（离线、旧版本服务端、响应异常）时不做任何判断，避免误判为有新版本。
  if (!serverBuildId) return
  if (serverBuildId === __APP_BUILD_ID__) {
    if (pendingBuildId) {
      pendingBuildId = null
      uiState.available = false
      uiState.applying = false
      uiState.blocked = false
      stopIdlePoll()
    }
    writeStoredState(markAutoRefreshSuccess())
    return
  }
  pendingBuildId = serverBuildId
  uiState.buildId = serverBuildId
  uiState.available = true
  uiState.blocked = isAutoRefreshBlocked(readStoredState(), serverBuildId, Date.now())
  evaluate()
}

async function checkForUpdates(force = false): Promise<void> {
  if (!initialized || refreshing || checking) return
  if (!force && Date.now() - lastCheckAt < RESUME_CHECK_GAP_MS) return
  lastCheckAt = Date.now()
  checking = true
  try {
    handleServerBuild(await fetchServerBuildId())
  } catch {
    // 离线或服务器暂时不可用：静默失败，下次恢复前台再试。
  } finally {
    checking = false
  }
}

/**
 * 处理上一次刷新留下的标记：
 * 构建号变了说明更新成功，清空计数；没变说明刷新没生效，记为一次失败。
 */
function resolveRefreshOutcome(): void {
  const marker = readMarker()
  if (!marker) return
  clearMarker()
  if (marker.from === __APP_BUILD_ID__) {
    writeStoredState(markAutoRefreshFailure(readStoredState(), marker.to, Date.now()))
    return
  }
  writeStoredState(markAutoRefreshSuccess())
}

/**
 * 立即检查服务器上的构建号。
 * 供其它界面在展示「发现新版本」前确认：如果只是运行中的旧构建，应该直接刷新而不是引导用户更新镜像。
 */
export async function checkAppBuildUpdate(): Promise<void> {
  await checkForUpdates(true)
}

/**
 * 手动强制刷新到服务器上的最新构建（忽略自动刷新的次数限制）。
 * 用于设置页按钮：自动更新被判定无效时给用户一个确定的出口。
 */
export function applyAppUpdateNow(): void {
  if (refreshing) return
  const target = pendingBuildId
  if (!target) {
    void checkForUpdates(true)
    return
  }
  writeStoredState(markAutoRefreshAttempt(readStoredState(), target, Date.now()))
  writeMarker(__APP_BUILD_ID__, target)
  refreshing = true
  uiState.applying = true
  stopIdlePoll()
  // 手动更新时总是清掉旧缓存并重新加载，确保拿到服务器上的新构建。
  void resetClientCaches().finally(reloadPage)
}

/** 在 main.ts 挂载应用前调用；开发环境或浏览器不支持 SW 时直接跳过。 */
export function setupAppUpdate(): void {
  if (initialized) return
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !import.meta.env.PROD) return
  initialized = true
  resolveRefreshOutcome()

  // 部署后旧构建的动态 import 地址会 404，页面只剩外壳（表现为进入后一片空白）。
  // 此时只强制刷新一次；应用正常运行一段时间后清除标记，之后的部署仍能自动恢复。
  window.addEventListener('vite:preloadError', (event) => {
    if (reloading || refreshing) return
    event.preventDefault()
    let reloadedBefore = false
    try {
      reloadedBefore = sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1'
    } catch {
      // 存储不可用时按未刷新处理。
    }
    if (reloadedBefore) return
    try {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
    } catch {
      // ignore
    }
    reloadPage()
  })
  window.setTimeout(() => {
    try {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY)
    } catch {
      // ignore
    }
  }, CHUNK_RELOAD_RESET_MS)

  // 记录最近的输入时间，用于判断现在刷新是否安全。
  window.addEventListener('input', noteInput, true)
  window.addEventListener('keydown', noteInput, true)
  window.addEventListener('compositionend', noteInput, true)

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, reg) {
      if (!reg) return
      registration = reg
      lastCheckAt = Date.now()
      // 页面打开后先查一次：部署恰好发生在使用期间也能很快发现。
      window.setTimeout(() => void checkForUpdates(true), 5000)
      // 使用期间定期检查，只在页面可见时请求，避免后台无意义地打服务器。
      window.setInterval(() => {
        if (document.visibilityState === 'visible') void checkForUpdates(true)
      }, CHECK_INTERVAL_MS)
    },
    onNeedRefresh() {
      // 新 SW 装好了只是一个信号：是否刷新由构建号比对决定，避免“有等待 SW 就刷新”的循环。
      void checkForUpdates(true)
    },
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates()
      evaluate()
      return
    }
    // 切到后台且没在输入/上传时直接完成刷新，用户回来看到的就是新版本。
    evaluate()
  })

  window.addEventListener('focus', () => {
    void checkForUpdates()
    evaluate()
  })
  window.addEventListener('online', () => void checkForUpdates(true))
}
