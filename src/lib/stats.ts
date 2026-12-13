import { fetchPostContent, fetchRemotePosts, haloRequest, postVersion, unwrapListedPost } from './halo'
import { currentAccountOwner } from './utils'
import type { HaloSettings, ListedPost } from '../types'

/** Halo 控制台仪表盘统计（/apis/api.console.halo.run/v1alpha1/stats）。 */
export interface DashboardStats {
  posts: number
  comments: number
  approvedComments: number
  visits: number
  upvotes: number
  users: number
}

const WORDS_CACHE_PREFIX = 'halo-quill-post-words'

interface WordsCache {
  /** postName -> { version, words }，仅保留已发布文章的条目。 */
  entries: Record<string, { version: string; words: number }>
  /** 已发布文章的总字数。 */
  total: number
  /** 已发布文章数量。 */
  publishedCount: number
  computedAt: number
}

/** 已发布文章的统计结果。 */
export interface PublishedStats {
  words: number
  publishedCount: number
}

function ownerKey(settings: HaloSettings): string {
  return currentAccountOwner() || settings.siteUrl || 'default'
}

function cacheKey(settings: HaloSettings): string {
  return `${WORDS_CACHE_PREFIX}:${ownerKey(settings)}`
}

function readWordsCache(settings: HaloSettings): WordsCache {
  const fallback: WordsCache = { entries: {}, total: 0, publishedCount: 0, computedAt: 0 }
  try {
    const raw = localStorage.getItem(cacheKey(settings))
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<WordsCache>
    if (!parsed || typeof parsed !== 'object' || !parsed.entries) return fallback
    // 旧版本缓存（含草稿、无 publishedCount 字段）视为失效，强制重新统计以保证口径一致。
    if (parsed.publishedCount === undefined) return fallback
    return {
      entries: parsed.entries,
      total: parsed.total ?? 0,
      publishedCount: parsed.publishedCount,
      computedAt: parsed.computedAt ?? 0,
    }
  } catch {
    return fallback
  }
}

function writeWordsCache(settings: HaloSettings, cache: WordsCache): void {
  try {
    localStorage.setItem(cacheKey(settings), JSON.stringify(cache))
  } catch {
    // 忽略：缓存写入失败不影响统计展示。
  }
}

/**
 * 粗略字数统计：CJK 字符每个计 1 字，其余按空白切分的词计 1 词。
 * 与 HaloQuill 编辑器底部的字数统计口径保持一致。
 */
export function countWords(html: string): number {
  if (!html) return 0
  const text = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/&#\d+;/gi, ' ')
    .trim()
  if (!text) return 0
  const cjk = (text.match(/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/g) ?? []).length
  const latin = (text.replace(/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/g, ' ').match(/[A-Za-z0-9]+/g) ?? []).length
  return cjk + latin
}

/** 获取仪表盘统计（文章数、评论数、浏览量等），一次请求。 */
export async function fetchDashboardStats(settings: HaloSettings): Promise<DashboardStats> {
  const body = await haloRequest<Partial<DashboardStats>>(
    '/apis/api.console.halo.run/v1alpha1/stats',
    settings,
  )
  return {
    posts: Number(body?.posts ?? 0),
    comments: Number(body?.comments ?? 0),
    approvedComments: Number(body?.approvedComments ?? 0),
    visits: Number(body?.visits ?? 0),
    upvotes: Number(body?.upvotes ?? 0),
    users: Number(body?.users ?? 0),
  }
}

function postNameOf(listed: ListedPost): string {
  try {
    return unwrapListedPost(listed).metadata?.name ?? ''
  } catch {
    return ''
  }
}

/** 仅统计已发布且未删除的文章：Halo 控制台 stats.posts 含草稿，故自行按 spec.publish 过滤。 */
function isPublishedPost(listed: ListedPost): boolean {
  try {
    const post = unwrapListedPost(listed)
    return !post.spec?.deleted && Boolean(post.spec?.publish)
  } catch {
    return false
  }
}

/**
 * 计算已发布文章的总字数与篇数：基于本地缓存，只重新抓取版本发生变化的文章正文。
 * 首次运行会逐篇拉取已发布文章正文（后台执行），之后增量更新，开销很小。
 */
export async function refreshTotalWords(settings: HaloSettings): Promise<PublishedStats> {
  const cache = readWordsCache(settings)
  const allPosts = await fetchRemotePosts(settings)
  const publishedPosts = allPosts.filter(isPublishedPost)
  const known = new Map(Object.entries(cache.entries))
  const tasks: Promise<void>[] = []
  const queue = [...publishedPosts]

  const worker = async (): Promise<void> => {
    while (queue.length) {
      const listed = queue.shift()
      if (!listed) break
      const postName = postNameOf(listed)
      if (!postName) continue
      const version = postVersion(listed)
      const cached = known.get(postName)
      if (cached && cached.version === version) continue
      try {
        const html = await fetchPostContent(postName, settings)
        cache.entries[postName] = { version, words: countWords(html) }
      } catch {
        // 单篇抓取失败保留旧值或跳过。
      }
    }
  }

  const CONCURRENCY = 4
  for (let i = 0; i < CONCURRENCY; i += 1) {
    tasks.push(worker())
  }
  await Promise.all(tasks)

  // 清理缓存：只保留仍然存在且已发布的文章（草稿/已删除的不计入统计）。
  const liveNames = new Set<string>()
  for (const listed of publishedPosts) {
    const name = postNameOf(listed)
    if (name) liveNames.add(name)
  }
  for (const name of Object.keys(cache.entries)) {
    if (!liveNames.has(name)) delete cache.entries[name]
  }

  cache.total = Object.values(cache.entries).reduce((sum, entry) => sum + (entry.words || 0), 0)
  cache.publishedCount = publishedPosts.length
  cache.computedAt = Date.now()
  writeWordsCache(settings, cache)
  return { words: cache.total, publishedCount: cache.publishedCount }
}

/** 读取已缓存的已发布文章统计（无需网络），没有缓存时返回 0。 */
export function cachedPublishedStats(settings: HaloSettings): PublishedStats {
  const cache = readWordsCache(settings)
  return { words: cache.total, publishedCount: cache.publishedCount }
}
