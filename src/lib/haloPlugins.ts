/**
 * 检测当前 Halo 是否安装并启用了三个编辑器配套插件。
 *
 * 编辑器只在插件可用时展示对应入口（斜杠菜单、工具栏插入项等），
 * 避免插入前台无法渲染的内容。检测结果按站点缓存：
 * - 打开编辑器时先同步套用缓存，避免入口闪烁；
 * - 缓存超过 30 秒时在后台重新检测；
 * - 检测失败时保留缓存；没有缓存则维持「全部可用」的降级状态，
 *   让离线写作仍然能用，不会因为一次请求失败把功能全部藏起来。
 */
import { reactive } from 'vue'
import type { HaloSettings } from '../types'
import { haloRequest } from './halo'
import { normalizeSiteUrl } from './utils'

export type HaloPluginKey = 'contentWidgets' | 'hyperlinkCard' | 'kmath'

export interface HaloPluginAvailability {
  /** plugin-content-widgets：文章组件 */
  contentWidgets: boolean
  /** plugin-hyperlink-card：超链接卡片 */
  hyperlinkCard: boolean
  /** plugin-kmath：行内 / 块级公式 */
  kmath: boolean
}

export type PluginDetectionSource = 'default' | 'cache' | 'remote'

interface CachedPlugins {
  siteUrl: string
  checkedAt: number
  plugins: HaloPluginAvailability
}

interface HaloPluginRecord {
  metadata?: { name?: string }
  spec?: { enabled?: boolean; pluginName?: string; displayName?: string }
  status?: { phase?: string }
}

interface HaloPluginList {
  items?: HaloPluginRecord[]
}

const CACHE_KEY = 'haloquill-halo-plugins-v1'
/** 缓存最长保留 24 小时：检测失败时仍能用旧结果做降级。 */
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
/** 两次后台检测的最小间隔，避免频繁请求插件列表，同时让刚启用的插件尽快出现。 */
const REVALIDATE_GAP_MS = 30 * 1000

const PLUGIN_ENDPOINTS = [
  '/apis/plugin.api.halo.run/v1alpha1/plugins',
  '/apis/api.console.halo.run/v1alpha1/plugins',
]

const PLUGIN_MATCHERS: Record<HaloPluginKey, RegExp> = {
  contentWidgets: /content[-_\s]?widgets?|文章组件/i,
  hyperlinkCard: /hyperlink[-_\s]?cards?|链接卡片/i,
  kmath: /k[-_\s]?math/i,
}

const ALL_AVAILABLE: HaloPluginAvailability = {
  contentWidgets: true,
  hyperlinkCard: true,
  kmath: true,
}

export const pluginAvailability = reactive<HaloPluginAvailability>({ ...ALL_AVAILABLE })

export const pluginDetection = reactive<{
  source: PluginDetectionSource
  checkedAt: number
  error: string
}>({
  source: 'default',
  checkedAt: 0,
  error: '',
})

let inflight: Promise<void> | null = null

function sameSite(a: string, b: string): boolean {
  return normalizeSiteUrl(a).toLowerCase() === normalizeSiteUrl(b).toLowerCase()
}

function isAvailability(value: unknown): value is HaloPluginAvailability {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.contentWidgets === 'boolean'
    && typeof record.hyperlinkCard === 'boolean'
    && typeof record.kmath === 'boolean'
}

/** 读取指定站点的缓存；换站点后旧缓存直接失效。 */
export function readPluginCache(siteUrl: string): CachedPlugins | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedPlugins>
    if (!parsed || typeof parsed.siteUrl !== 'string' || typeof parsed.checkedAt !== 'number') return null
    if (!isAvailability(parsed.plugins)) return null
    if (!sameSite(parsed.siteUrl, siteUrl)) return null
    if (Date.now() - parsed.checkedAt > CACHE_TTL_MS) return null
    return { siteUrl: parsed.siteUrl, checkedAt: parsed.checkedAt, plugins: parsed.plugins }
  } catch {
    return null
  }
}

function writePluginCache(siteUrl: string, plugins: HaloPluginAvailability): void {
  try {
    const record: CachedPlugins = { siteUrl: normalizeSiteUrl(siteUrl), checkedAt: Date.now(), plugins }
    localStorage.setItem(CACHE_KEY, JSON.stringify(record))
  } catch {
    // 隐私模式或存储已满时忽略，检测结果仍然在当前会话生效。
  }
}

function applyAvailability(
  plugins: HaloPluginAvailability,
  source: PluginDetectionSource,
  checkedAt: number,
): void {
  Object.assign(pluginAvailability, plugins)
  pluginDetection.source = source
  pluginDetection.checkedAt = checkedAt
}

function resetAvailability(): void {
  Object.assign(pluginAvailability, ALL_AVAILABLE)
  pluginDetection.source = 'default'
  pluginDetection.checkedAt = 0
}

function pluginName(plugin: HaloPluginRecord): string {
  return [plugin.metadata?.name, plugin.spec?.pluginName, plugin.spec?.displayName]
    .filter(Boolean)
    .join(' ')
}

/**
 * 解析插件列表接口返回值。
 * 返回 null 表示响应结构无法识别（按检测失败处理，而不是把所有功能关掉）。
 */
export function parseHaloPluginAvailability(body: unknown): HaloPluginAvailability | null {
  const items = (body as HaloPluginList | null)?.items
  if (!Array.isArray(items)) return null
  const availability: HaloPluginAvailability = { ...ALL_AVAILABLE, contentWidgets: false, hyperlinkCard: false, kmath: false }

  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const name = pluginName(item)
    if (!name) continue
    // 安装但未启用的插件不能提供前台渲染能力；启动失败或已停止的同样跳过。
    if (item.spec?.enabled === false) continue
    const phase = (item.status?.phase ?? '').toUpperCase()
    if (phase === 'FAILED' || phase === 'STOPPED') continue
    for (const key of Object.keys(PLUGIN_MATCHERS) as HaloPluginKey[]) {
      if (PLUGIN_MATCHERS[key].test(name)) availability[key] = true
    }
  }
  return availability
}

async function fetchPluginAvailability(settings: HaloSettings): Promise<HaloPluginAvailability> {
  let lastError: unknown = new Error('无法获取插件列表')
  for (const path of PLUGIN_ENDPOINTS) {
    try {
      const body = await haloRequest<unknown>(path, settings)
      const availability = parseHaloPluginAvailability(body)
      if (availability) return availability
      lastError = new Error('插件列表格式无法识别')
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('无法获取插件列表')
}

/** 后台重新检测并缓存；并发调用会复用同一个请求。 */
export function refreshHaloPlugins(settings: HaloSettings): Promise<void> {
  if (inflight) return inflight
  const task = (async () => {
    try {
      const availability = await fetchPluginAvailability(settings)
      applyAvailability(availability, 'remote', Date.now())
      pluginDetection.error = ''
      writePluginCache(settings.siteUrl, availability)
    } catch (error) {
      // 失败时保留缓存或默认值，入口不会因为网络问题突然消失。
      pluginDetection.error = error instanceof Error ? error.message : '插件检测失败'
    }
  })()
  inflight = task
  task.finally(() => {
    if (inflight === task) inflight = null
  })
  return task
}

/**
 * 编辑器初始化时调用：同步应用缓存，再按需后台检测。
 * 未登录或未配置站点时不做请求，入口保持可用。
 */
export function prepareHaloPlugins(settings: HaloSettings): void {
  if (!settings.siteUrl.trim() || !settings.token.trim()) {
    resetAvailability()
    return
  }
  const cached = readPluginCache(settings.siteUrl)
  if (cached) applyAvailability(cached.plugins, 'cache', cached.checkedAt)
  else resetAvailability()

  const needsRefresh = !cached || Date.now() - cached.checkedAt > REVALIDATE_GAP_MS
  if (needsRefresh) void refreshHaloPlugins(settings)
}
