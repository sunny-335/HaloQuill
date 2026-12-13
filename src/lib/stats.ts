import { fetchPostContent, fetchRemotePosts, haloRequest, postVersion } from './halo'
import { currentAccountOwner } from './utils'
import type { HaloSettings } from '../types'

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
  /** postName -> { version, words } */
  entries: Record<string, { version: string; words: number }>
  total: number
  computedAt: number
}

function ownerKey(settings: HaloSettings): string {
  return currentAccountOwner() || settings.siteUrl || 'default'
}

function cacheKey(settings: HaloSettings): string {
  return `${WORDS_CACHE_PREFIX}:${ownerKey(settings)}`
}

function readWordsCache(settings: HaloSettings): WordsCache {
  try {
    const raw = localStorage.getItem(cacheKey(settings))
    if (!raw) return { entries: {}, total: 0, computedAt: 0 }
    const parsed = JSON.parse(raw) as WordsCache
    if (!parsed || typeof parsed !== 'object' || !parsed.entries) {
      return { entries: {}, total: 0, computedAt: 0 }
    }
    return parsed
  } catch {
    return { entries: {}, total: 0, computedAt: 0 }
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

/**
 * 计算全部文章的总字数：基于本地缓存，只重新抓取版本发生变化的文章正文。
 * 首次运行会逐篇拉取正文（后台执行），之后增量更新，开销很小。
 */
export async function refreshTotalWords(settings: HaloSettings): Promise<number> {
  const cache = readWordsCache(settings)
  const posts = await fetchRemotePosts(settings)
  const known = new Map(Object.entries(cache.entries))
  const tasks: Promise<void>[] = []
  const queue = [...posts]

  const worker = async (): Promise<void> => {
    while (queue.length) {
      const listed = queue.shift()
      if (!listed) break
      let postName = ''
      let version = ''
      try {
        const unwrapped = listed.post ?? (listed as { metadata?: { name?: string } })
        postName = unwrapped.metadata?.name ?? ''
        version = postVersion(listed)
      } catch {
        continue
      }
      if (!postName) continue
      const cached = known.get(postName)
      if (cached && cached.version === version) continue
      try {
        const html = await fetchPostContent(postName, settings)
        const words = countWords(html)
        cache.entries[postName] = { version, words }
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

  // 清理已删除的文章缓存。
  const liveNames = new Set<string>()
  for (const listed of posts) {
    try {
      const unwrapped = listed.post ?? (listed as { metadata?: { name?: string } })
      if (unwrapped.metadata?.name) liveNames.add(unwrapped.metadata.name)
    } catch {
      // 忽略。
    }
  }
  for (const name of Object.keys(cache.entries)) {
    if (!liveNames.has(name)) delete cache.entries[name]
  }

  cache.total = Object.values(cache.entries).reduce((sum, entry) => sum + (entry.words || 0), 0)
  cache.computedAt = Date.now()
  writeWordsCache(settings, cache)
  return cache.total
}

/** 读取已缓存的总字数（无需网络），没有缓存时返回 0。 */
export function cachedTotalWords(settings: HaloSettings): number {
  return readWordsCache(settings).total
}
