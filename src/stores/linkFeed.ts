import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  detectLinkFeedSupport,
  fetchFeedItems,
  fetchFeedLinks,
  fetchFeedSummary,
  fetchUnreadSummary,
  markFeedItemsRead,
  refreshLinkFeed,
  setItemFavorite,
  setItemRead,
  setItemReadLater,
  setItemsHidden,
  type FeedLink,
  type FeedQuery,
  type LinkFeedItem,
  type LinkFeedItemSummary,
  type LinkFeedUnreadSummary,
} from '../lib/linkFeed'
import { currentAccountOwner } from '../lib/utils'
import { useSettingsStore } from './settings'

const SUPPORT_PREFIX = 'halo-quill-linkfeed-support'
const DATA_PREFIX = 'halo-quill-linkfeed-data'
/** 本地缓存最多保留的条目数，避免占用过多 localStorage。 */
const MAX_CACHED_ITEMS = 200

export type FeedTab = 'all' | 'unread' | 'favorite' | 'readLater'

function ownerKey(): string {
  const settings = useSettingsStore()
  const owner = currentAccountOwner() || settings.config.siteUrl
  return owner || 'default'
}

function supportCacheKey(): string {
  return `${SUPPORT_PREFIX}:${ownerKey()}`
}

function dataCacheKey(): string {
  return `${DATA_PREFIX}:${ownerKey()}`
}

function readSupportCache(): boolean {
  try {
    return localStorage.getItem(supportCacheKey()) === '1'
  } catch {
    return false
  }
}

function writeSupportCache(supported: boolean): void {
  try {
    if (supported) localStorage.setItem(supportCacheKey(), '1')
    else localStorage.removeItem(supportCacheKey())
  } catch {
    // 忽略：本地存储不可用时只影响首屏菜单出现时机。
  }
}

interface CachedData {
  items: LinkFeedItem[]
  summary: LinkFeedItemSummary
  unread: LinkFeedUnreadSummary
  links: FeedLink[]
  tab: FeedTab
  linkFilter: string
  savedAt: number
}

function readDataCache(): CachedData | null {
  try {
    const raw = localStorage.getItem(dataCacheKey())
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedData>
    if (!parsed || !Array.isArray(parsed.items)) return null
    // 兼容旧版本缓存：缺少统计字段时补默认值，避免页面读取 undefined 崩溃。
    return {
      items: parsed.items,
      summary: parsed.summary ?? { hiddenCount: 0, favoriteCount: 0, readLaterCount: 0 },
      unread: parsed.unread ?? { totalUnreadCount: 0, unreadCountsByLinkName: {} },
      links: Array.isArray(parsed.links) ? parsed.links : [],
      tab: parsed.tab ?? 'all',
      linkFilter: parsed.linkFilter ?? '',
      savedAt: parsed.savedAt ?? 0,
    }
  } catch {
    return null
  }
}

function writeDataCache(
  items: LinkFeedItem[],
  summary: LinkFeedItemSummary,
  unread: LinkFeedUnreadSummary,
  links: FeedLink[],
  tab: FeedTab,
  linkFilter: string,
): void {
  try {
    const snapshot: CachedData = {
      items: items.slice(0, MAX_CACHED_ITEMS),
      summary,
      unread,
      links,
      tab,
      linkFilter,
      savedAt: Date.now(),
    }
    localStorage.setItem(dataCacheKey(), JSON.stringify(snapshot))
  } catch {
    // 缓存写入失败（如配额已满）不影响在线浏览。
  }
}

function clearDataCache(): void {
  try {
    localStorage.removeItem(dataCacheKey())
  } catch {
    // 忽略。
  }
}

function mergeItems(current: LinkFeedItem[], incoming: LinkFeedItem[]): LinkFeedItem[] {
  const map = new Map<string, LinkFeedItem>()
  for (const item of current) map.set(item.id, item)
  for (const item of incoming) map.set(item.id, item)
  // 保持 current 在前，incoming 追加在末尾（游标分页本身已按时间倒序）。
  const result: LinkFeedItem[] = []
  for (const item of current) {
    const merged = map.get(item.id)
    if (merged) {
      result.push(merged)
      map.delete(item.id)
    }
  }
  for (const item of incoming) {
    const merged = map.get(item.id)
    if (merged) result.push(merged)
  }
  return result
}

function normalizeUnread(summary: Partial<LinkFeedUnreadSummary> | null): LinkFeedUnreadSummary | null {
  if (!summary) return null
  return {
    totalUnreadCount: summary.totalUnreadCount ?? 0,
    unreadCountsByLinkName: summary.unreadCountsByLinkName ?? {},
  }
}

/**
 * 「订阅」是可选插件（plugin-links 的 RSS 订阅），未安装/未启用时导航中不出现。
 * 已抓取的 RSS 条目会缓存到本地，进入页面先渲染缓存再异步刷新。
 */
export const useFeedStore = defineStore('linkFeed', () => {
  // 插件支持检测（按账号缓存，与瞬间一致）
  const supported = ref(readSupportCache())
  const checked = ref(false)
  const checking = ref(false)

  // 订阅数据
  const items = ref<LinkFeedItem[]>([])
  const hasNext = ref(false)
  const loading = ref(false)
  const loadingMore = ref(false)
  const error = ref('')
  const loaded = ref(false)
  /** 是否已用本地缓存完成过首次回填；切换标签/来源后不再回填，避免覆盖用户刚选中的状态。 */
  const hydrated = ref(false)
  const tab = ref<FeedTab>('all')
  const linkFilter = ref('')
  const summary = ref<LinkFeedItemSummary>({ hiddenCount: 0, favoriteCount: 0, readLaterCount: 0 })
  const unread = ref<LinkFeedUnreadSummary>({ totalUnreadCount: 0, unreadCountsByLinkName: {} })
  const links = ref<FeedLink[]>([])

  let nextBeforePublishedAt: string | null = null
  let nextBeforeId: string | null = null
  /** 加载世代：每次 load/loadMore 自增，用于丢弃过期请求的回写，防止竞态覆盖。 */
  let loadSeq = 0

  async function detect(force = false): Promise<void> {
    if (checking.value) return
    if (checked.value && !force) return
    const settings = useSettingsStore()
    if (!settings.isConfigured) {
      supported.value = false
      checked.value = true
      return
    }
    checking.value = true
    try {
      const result = await detectLinkFeedSupport(settings.config)
      supported.value = result
      writeSupportCache(result)
    } finally {
      checked.value = true
      checking.value = false
    }
  }

  function reset(): void {
    supported.value = false
    checked.value = false
    items.value = []
    loaded.value = false
    hydrated.value = false
    loadSeq = 0
    clearDataCache()
  }

  function queryForCurrent(): FeedQuery {
    const query: FeedQuery = { limit: 30 }
    if (linkFilter.value) query.linkName = linkFilter.value
    if (tab.value === 'unread') query.read = false
    else if (tab.value === 'favorite') query.favorite = true
    else if (tab.value === 'readLater') query.readLater = true
    return query
  }

  function resetPagination(): void {
    hasNext.value = false
    nextBeforePublishedAt = null
    nextBeforeId = null
  }

  function persist(): void {
    writeDataCache(items.value, summary.value, unread.value, links.value, tab.value, linkFilter.value)
  }

  /** 先用本地缓存渲染（仅首次进入），再异步从 Halo 拉取最新数据。 */
  async function load(): Promise<void> {
    // 仅首次进入时回填本地缓存（恢复上次的标签/来源筛选）；切换标签、来源或刷新时不再回填，
    // 否则缓存中的 tab/linkFilter 会覆盖用户刚选中的值，导致无法切换。
    if (!hydrated.value) {
      hydrated.value = true
      const cached = readDataCache()
      if (cached) {
        items.value = cached.items
        summary.value = cached.summary
        unread.value = cached.unread
        links.value = cached.links
        if (cached.tab) tab.value = cached.tab
        if (cached.linkFilter) linkFilter.value = cached.linkFilter
        loaded.value = true
      }
    }
    const seq = ++loadSeq
    loading.value = true
    error.value = ''
    hasNext.value = false
    const settings = useSettingsStore().config
    try {
      const [page, sum, unreadSum, linkList] = await Promise.all([
        fetchFeedItems(settings, queryForCurrent()),
        fetchFeedSummary(settings).catch(() => null),
        fetchUnreadSummary(settings).catch(() => null),
        fetchFeedLinks(settings).catch(() => []),
      ])
      // 期间用户切换了标签/来源或做了写操作，丢弃本次过期结果，避免覆盖新状态。
      if (seq !== loadSeq) return
      items.value = page.items
      hasNext.value = page.hasNext
      nextBeforePublishedAt = page.nextBeforePublishedAt
      nextBeforeId = page.nextBeforeId
      if (sum) summary.value = sum
      const normalizedUnread = normalizeUnread(unreadSum)
      if (normalizedUnread) unread.value = normalizedUnread
      links.value = linkList
      loaded.value = true
      persist()
    } catch (err) {
      if (seq !== loadSeq) return
      error.value = err instanceof Error ? err.message : '订阅加载失败'
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function loadMore(): Promise<void> {
    if (!hasNext.value || loadingMore.value) return
    const seq = loadSeq
    loadingMore.value = true
    try {
      const settings = useSettingsStore().config
      const query: FeedQuery = {
        ...queryForCurrent(),
        beforePublishedAt: nextBeforePublishedAt ?? undefined,
        beforeId: nextBeforeId ?? undefined,
      }
      const page = await fetchFeedItems(settings, query)
      if (seq !== loadSeq) return
      items.value = mergeItems(items.value, page.items)
      hasNext.value = page.hasNext
      nextBeforePublishedAt = page.nextBeforePublishedAt
      nextBeforeId = page.nextBeforeId
      persist()
    } catch (err) {
      if (seq !== loadSeq) return
      error.value = err instanceof Error ? err.message : '加载更多失败'
    } finally {
      if (seq === loadSeq) loadingMore.value = false
    }
  }

  function reload(): Promise<void> {
    loaded.value = false
    return load()
  }

  function selectTab(next: FeedTab): void {
    if (tab.value === next) return
    tab.value = next
    items.value = []
    resetPagination()
    loaded.value = false
    void load()
  }

  function selectLink(name: string): void {
    if (linkFilter.value === name) return
    linkFilter.value = name
    items.value = []
    resetPagination()
    loaded.value = false
    void load()
  }

  function updateLocal(id: string, patch: Partial<LinkFeedItem>): void {
    const item = items.value.find((entry) => entry.id === id)
    if (item) Object.assign(item, patch)
  }

  /** 同步调整总数与分来源未读数；delta 为正表示新增未读，为负表示已读。 */
  function adjustUnread(linkName: string | undefined, delta: number): void {
    unread.value.totalUnreadCount = Math.max(0, unread.value.totalUnreadCount + delta)
    if (!linkName) return
    if (!unread.value.unreadCountsByLinkName) unread.value.unreadCountsByLinkName = {}
    const current = unread.value.unreadCountsByLinkName[linkName]
    if (delta < 0 && current === undefined) return
    unread.value.unreadCountsByLinkName[linkName] = Math.max(0, (current ?? 0) + delta)
  }

  async function toggleRead(id: string): Promise<void> {
    const item = items.value.find((entry) => entry.id === id)
    if (!item) return
    loadSeq += 1
    const next = !item.read
    updateLocal(id, { read: next })
    adjustUnread(item.linkName, next ? -1 : 1)
    persist()
    const ok = await setItemRead(useSettingsStore().config, id, next).catch(() => false)
    if (!ok) {
      updateLocal(id, { read: !next })
      // 服务端失败时回滚未读计数，避免徽标与真实数据长期不一致。
      adjustUnread(item.linkName, next ? 1 : -1)
      persist()
    }
  }

  async function toggleFavorite(id: string): Promise<void> {
    const item = items.value.find((entry) => entry.id === id)
    if (!item) return
    loadSeq += 1
    const next = !item.favorite
    updateLocal(id, { favorite: next })
    summary.value.favoriteCount = Math.max(0, summary.value.favoriteCount + (next ? 1 : -1))
    persist()
    const ok = await setItemFavorite(useSettingsStore().config, id, next).catch(() => false)
    if (!ok) {
      updateLocal(id, { favorite: !next })
      summary.value.favoriteCount = Math.max(0, summary.value.favoriteCount + (next ? -1 : 1))
      persist()
    }
  }

  async function toggleReadLater(id: string): Promise<void> {
    const item = items.value.find((entry) => entry.id === id)
    if (!item) return
    loadSeq += 1
    const next = !item.readLater
    updateLocal(id, { readLater: next })
    summary.value.readLaterCount = Math.max(0, summary.value.readLaterCount + (next ? 1 : -1))
    persist()
    const ok = await setItemReadLater(useSettingsStore().config, id, next).catch(() => false)
    if (!ok) {
      updateLocal(id, { readLater: !next })
      summary.value.readLaterCount = Math.max(0, summary.value.readLaterCount + (next ? -1 : 1))
      persist()
    }
  }

  async function markAllRead(): Promise<number> {
    const settings = useSettingsStore().config
    const result = await markFeedItemsRead(settings, linkFilter.value || undefined)
    // 作废进行中的加载，避免其用旧的未读计数覆盖本次结果。
    loadSeq += 1
    for (const item of items.value) {
      if (!item.read) item.read = true
    }
    // 乐观清零当前来源（未选择来源时清零全部），随后用服务端摘要校准，保证徽标准确。
    const scope = linkFilter.value
    if (scope) {
      if (!unread.value.unreadCountsByLinkName) unread.value.unreadCountsByLinkName = {}
      const cleared = unread.value.unreadCountsByLinkName[scope] ?? 0
      unread.value.unreadCountsByLinkName[scope] = 0
      unread.value.totalUnreadCount = Math.max(0, unread.value.totalUnreadCount - cleared)
    } else {
      unread.value.totalUnreadCount = 0
      unread.value.unreadCountsByLinkName = {}
    }
    const unreadSum = await fetchUnreadSummary(settings).catch(() => null)
    const normalized = normalizeUnread(unreadSum)
    if (normalized) unread.value = normalized
    persist()
    // 当前在「未读」标签时，列表应刷新为最新（已全部已读，通常为空）。
    if (tab.value === 'unread') {
      items.value = []
      resetPagination()
      loaded.value = false
      void load()
    }
    return result.updatedCount
  }

  async function hideItem(id: string): Promise<void> {
    await setItemsHidden(useSettingsStore().config, [id], true)
    items.value = items.value.filter((entry) => entry.id !== id)
    persist()
  }

  async function refreshSource(name: string): Promise<void> {
    await refreshLinkFeed(useSettingsStore().config, name)
    await reload()
  }

  return {
    supported,
    checked,
    checking,
    detect,
    reset,
    items,
    hasNext,
    loading,
    loadingMore,
    error,
    loaded,
    tab,
    linkFilter,
    summary,
    unread,
    links,
    load,
    loadMore,
    reload,
    selectTab,
    selectLink,
    toggleRead,
    toggleFavorite,
    toggleReadLater,
    markAllRead,
    hideItem,
    refreshSource,
  }
})
