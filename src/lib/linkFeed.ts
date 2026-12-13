import { haloRequest } from './halo'
import type { HaloListResult, HaloSettings } from '../types'

/**
 * 链接管理插件（plugin-links）控制台接口：RSS 订阅条目。
 * 端点与插件源码 LinkFeedEndpoint 保持一致。
 */
const LINK_FEED_API = '/apis/console.api.link.halo.run/v1alpha1'

/** 已缓存的 RSS / Atom 订阅条目（插件侧 SQLite 缓存，非 Halo 扩展存储）。 */
export interface LinkFeedItem {
  id: string
  linkName: string
  feedUrl?: string
  guid?: string
  url?: string
  title?: string
  summary?: string
  author?: string
  publishedAt?: string
  updatedAt?: string
  firstSeenAt?: string
  fetchedAt?: string
  contentHash?: string
  read?: boolean
  favorite?: boolean
  readLater?: boolean
  hidden?: boolean
}

/** 游标分页结果：两个游标必须同时使用，hasNext=false 时停止。 */
export interface LinkFeedItemPage {
  items: LinkFeedItem[]
  nextBeforePublishedAt: string | null
  nextBeforeId: string | null
  hasNext: boolean
}

/** 全局隐藏 / 收藏 / 稍后阅读条目精确总数。 */
export interface LinkFeedItemSummary {
  hiddenCount: number
  favoriteCount: number
  readLaterCount: number
}

/** 未读统计：总数 + 各链接未读数。 */
export interface LinkFeedUnreadSummary {
  totalUnreadCount: number
  unreadCountsByLinkName: Record<string, number>
}

export interface LinkFeedMarkReadResult {
  updatedCount: number
}

export interface FeedLink {
  metadata: { name: string; [key: string]: unknown }
  spec?: {
    displayName?: string
    url?: string
    logo?: string
    groupName?: string
    rssEnabled?: boolean
    [key: string]: unknown
  }
}

export interface FeedQuery {
  linkName?: string
  groupName?: string
  read?: boolean
  favorite?: boolean
  readLater?: boolean
  hidden?: boolean
  beforePublishedAt?: string
  beforeId?: string
  limit?: number
}

function buildQuery(query: FeedQuery): string {
  const params = new URLSearchParams()
  if (query.linkName) params.set('linkName', query.linkName)
  if (query.groupName) params.set('groupName', query.groupName)
  if (query.read !== undefined) params.set('read', String(query.read))
  if (query.favorite !== undefined) params.set('favorite', String(query.favorite))
  if (query.readLater !== undefined) params.set('readLater', String(query.readLater))
  if (query.hidden !== undefined) params.set('hidden', String(query.hidden))
  if (query.beforePublishedAt) params.set('beforePublishedAt', query.beforePublishedAt)
  if (query.beforeId) params.set('beforeId', query.beforeId)
  if (query.limit !== undefined) params.set('limit', String(query.limit))
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

/**
 * 检测当前站点是否安装并启用了「链接管理」插件，且其 RSS 订阅存储可用。
 * 先直接探测控制台条目接口：能访问就说明插件已启用且当前账号有权限。
 */
export async function detectLinkFeedSupport(settings: HaloSettings): Promise<boolean> {
  try {
    await haloRequest(`${LINK_FEED_API}/rss/items?limit=1`, settings)
    return true
  } catch {
    try {
      const result = await haloRequest<HaloListResult<{
        metadata: { name: string }
        spec?: { enabled?: boolean }
      }>>('/apis/plugin.halo.run/v1alpha1/plugins?page=1&size=200', settings)
      const plugin = result.items?.find((item) => item.metadata.name === 'plugin-links')
      return Boolean(plugin && plugin.spec?.enabled !== false)
    } catch {
      return false
    }
  }
}

/** 游标分页查询已缓存的 RSS 条目。 */
export async function fetchFeedItems(
  settings: HaloSettings,
  query: FeedQuery = {},
): Promise<LinkFeedItemPage> {
  return haloRequest<LinkFeedItemPage>(`${LINK_FEED_API}/rss/items${buildQuery(query)}`, settings)
}

/** 全局隐藏 / 收藏 / 稍后阅读条目精确总数。 */
export async function fetchFeedSummary(settings: HaloSettings): Promise<LinkFeedItemSummary> {
  return haloRequest<LinkFeedItemSummary>(`${LINK_FEED_API}/rss/items/-/summary`, settings)
}

/** 未读统计：总数与各链接未读数。 */
export async function fetchUnreadSummary(settings: HaloSettings): Promise<LinkFeedUnreadSummary> {
  return haloRequest<LinkFeedUnreadSummary>(`${LINK_FEED_API}/rss/items/-/unread-summary`, settings)
}

/** 标记单个条目的已读 / 未读。返回 false 表示条目不存在（404）。 */
export async function setItemRead(
  settings: HaloSettings,
  id: string,
  read: boolean,
): Promise<boolean> {
  try {
    await haloRequest(`${LINK_FEED_API}/rss/items/${encodeURIComponent(id)}/read?read=${read}`, settings, {
      method: 'POST',
    })
    return true
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 404) {
      return false
    }
    throw error
  }
}

/** 标记单个条目的收藏 / 取消收藏。 */
export async function setItemFavorite(
  settings: HaloSettings,
  id: string,
  favorite: boolean,
): Promise<boolean> {
  try {
    await haloRequest(
      `${LINK_FEED_API}/rss/items/${encodeURIComponent(id)}/favorite?favorite=${favorite}`,
      settings,
      { method: 'POST' },
    )
    return true
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 404) {
      return false
    }
    throw error
  }
}

/** 标记单个条目的稍后阅读 / 取消。 */
export async function setItemReadLater(
  settings: HaloSettings,
  id: string,
  readLater: boolean,
): Promise<boolean> {
  try {
    await haloRequest(
      `${LINK_FEED_API}/rss/items/${encodeURIComponent(id)}/read-later?readLater=${readLater}`,
      settings,
      { method: 'POST' },
    )
    return true
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 404) {
      return false
    }
    throw error
  }
}

/** 批量设置隐藏状态（隐藏的条目不会出现在普通/收藏/稍后读列表里）。 */
export async function setItemsHidden(
  settings: HaloSettings,
  ids: string[],
  hidden: boolean,
): Promise<{ requestedCount: number; updatedCount: number }> {
  return haloRequest(`${LINK_FEED_API}/rss/items/-/hidden`, settings, {
    method: 'POST',
    body: { ids, hidden },
  })
}

/** 将指定链接（或全部）可见未读条目标为已读。 */
export async function markFeedItemsRead(
  settings: HaloSettings,
  linkName?: string,
): Promise<LinkFeedMarkReadResult> {
  const qs = linkName ? `?linkName=${encodeURIComponent(linkName)}` : ''
  return haloRequest<LinkFeedMarkReadResult>(`${LINK_FEED_API}/rss/items/-/read${qs}`, settings, {
    method: 'POST',
  })
}

/** 刷新已启用 RSS 的链接，更新文章缓存。 */
export async function refreshLinkFeed(
  settings: HaloSettings,
  linkName: string,
): Promise<void> {
  await haloRequest(`${LINK_FEED_API}/links/${encodeURIComponent(linkName)}/rss/refresh`, settings, {
    method: 'POST',
  })
}

/** 读取链接列表（控制台接口），用于按来源筛选与显示来源信息。 */
export async function fetchFeedLinks(settings: HaloSettings): Promise<FeedLink[]> {
  const result = await haloRequest<HaloListResult<FeedLink>>(
    `${LINK_FEED_API}/links?page=1&size=200`,
    settings,
  )
  return result.items ?? []
}
