/**
 * 新版本自动更新。
 *
 * PWA 的 Service Worker 只有在浏览器主动检查更新时才可能发现新部署。
 * 这里定时检查、回到前台时检查，并在发现新版本后自动刷新页面：
 * 正在输入或上传时短暂等待，避免把刚敲的内容丢掉。
 */
import { registerSW } from 'virtual:pwa-register'
import { showToast } from 'vant'
import { activeUploadCount } from './uploadState'

/** 后台轮询间隔：部署后最迟约 15 分钟被发现，切回前台时会额外提前检查。 */
const CHECK_INTERVAL_MS = 15 * 60 * 1000
/** 前台聚焦 / 恢复可见时最多每 30 秒检查一次，避免频繁请求 sw.js。 */
const RESUME_CHECK_GAP_MS = 30 * 1000
/** 发现新版本但正在输入时，每 4 秒确认一次是否已经空闲。 */
const RELOAD_POLL_MS = 4000
/** 停止输入超过这个时间就认为可以安全刷新（草稿自动保存约 1.2 秒完成）。 */
const EDIT_IDLE_MS = 15 * 1000

type UpdateServiceWorker = (reloadPage?: boolean) => Promise<void>

let registration: ServiceWorkerRegistration | null = null
let updateServiceWorker: UpdateServiceWorker | null = null
let refreshing = false
let updateReady = false
let toastShown = false
let lastCheckAt = 0
let lastInputAt = 0
let reloadTimer: number | null = null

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

function stopReloadPoll(): void {
  if (reloadTimer === null) return
  window.clearInterval(reloadTimer)
  reloadTimer = null
}

function reloadApplication(): void {
  if (refreshing) return
  refreshing = true
  stopReloadPoll()
  // 有等待中的新 SW 时先让它接管，控制器切换后页面会自动刷新；
  // 没有等待中的 worker（或浏览器没触发 controllerchange）时直接强制刷新。
  if (registration?.waiting && updateServiceWorker) {
    void updateServiceWorker(true).catch(() => window.location.reload())
    window.setTimeout(() => window.location.reload(), 3000)
    return
  }
  window.location.reload()
}

function applyUpdateWhenIdle(): void {
  if (!updateReady || refreshing) return
  if (!isBusy()) {
    reloadApplication()
    return
  }
  if (!toastShown) {
    toastShown = true
    showToast({ message: '新版本已准备好，停止输入后会自动刷新', duration: 4000 })
  }
  if (reloadTimer !== null) return
  reloadTimer = window.setInterval(() => {
    if (refreshing) {
      stopReloadPoll()
      return
    }
    if (!isBusy()) reloadApplication()
  }, RELOAD_POLL_MS)
}

function markUpdateReady(): void {
  if (updateReady) return
  updateReady = true
  applyUpdateWhenIdle()
}

async function checkForUpdates(force = false): Promise<void> {
  if (!registration || refreshing) return
  if (!force && Date.now() - lastCheckAt < RESUME_CHECK_GAP_MS) return
  lastCheckAt = Date.now()
  try {
    await registration.update()
  } catch {
    // 离线或服务器暂时不可用时静默失败，下次恢复前台再试。
  }
}

/** 监听新 SW 从 installed 变成 waiting 的时机。 */
function watchRegistration(reg: ServiceWorkerRegistration): void {
  registration = reg
  if (reg.waiting && navigator.serviceWorker.controller) markUpdateReady()
  reg.addEventListener('updatefound', () => {
    const installing = reg.installing
    if (!installing) return
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        markUpdateReady()
      }
    })
  })
}

/** 在 main.ts 挂载应用后调用；开发环境或浏览器不支持 SW 时直接跳过。 */
export function setupAppUpdate(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !import.meta.env.PROD) return

  // 记录最近的输入时间，用于判断现在刷新是否安全。
  window.addEventListener('input', noteInput, true)
  window.addEventListener('keydown', noteInput, true)
  window.addEventListener('compositionend', noteInput, true)

  updateServiceWorker = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, reg) {
      if (!reg) return
      watchRegistration(reg)
      lastCheckAt = Date.now()
      // 页面打开后先查一次，部署恰好发生在浏览期间也能很快发现。
      window.setTimeout(() => void checkForUpdates(true), 5000)
      window.setInterval(() => void checkForUpdates(true), CHECK_INTERVAL_MS)
    },
    onNeedRefresh() {
      markUpdateReady()
    },
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates()
      applyUpdateWhenIdle()
    } else if (updateReady && !isBusy()) {
      // 切到后台且没有未保存的输入时，直接完成刷新。
      reloadApplication()
    }
  })

  window.addEventListener('focus', () => {
    void checkForUpdates()
    applyUpdateWhenIdle()
  })
  window.addEventListener('online', () => void checkForUpdates(true))
}
