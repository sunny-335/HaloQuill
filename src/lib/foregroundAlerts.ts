import type { HaloSettings } from '../types'
import { commentSubjectTitle, fetchCommentReplies, fetchComments, type ListedComment } from './comments'
import { plainText } from './utils'

export interface CommentAlert {
  title: string
  body: string
  tag: string
}

interface ThreadAlertState {
  pendingReplyCount: number
  lastReplyTime: string
}

export interface CommentAlertState {
  watermark: string
  threads: Record<string, ThreadAlertState>
}

const MAX_ALERTS_PER_POLL = 4
const MAX_THREAD_STATES = 500
const POLL_INTERVAL_MS = 60_000

function timeValue(value: unknown): number {
  const time = Date.parse(String(value ?? ''))
  return Number.isFinite(time) ? time : 0
}

function creationTime(item: ListedComment): string {
  return item.comment.spec.creationTime || item.comment.metadata.creationTimestamp || ''
}

function authorName(item: ListedComment): string {
  return item.owner?.displayName?.trim() || item.comment.spec.owner?.displayName?.trim() || '匿名'
}

function isSelfAuthored(item: ListedComment, selfUsername: string): boolean {
  if (!selfUsername) return false
  const owner = item.owner ?? item.comment.spec.owner
  return owner?.kind === 'User'
    && String(owner.name ?? '').trim().toLocaleLowerCase() === selfUsername.toLocaleLowerCase()
}

export interface CommentAlertOptions {
  /** 当前登录的 Halo 用户名，用于过滤自己发的评论。 */
  selfUsername?: string
  /** 本轮新增回复全部由自己发出的评论串名称，用于跳过回复提醒。 */
  selfReplyThreads?: Set<string>
}

/**
 * 比较两轮评论快照。previous 为 null 表示首次运行，只建立基线，不提醒历史消息；
 * 时间统一转成毫秒比较，避免 Halo 返回带时区偏移的时间时字符串比较出错。
 */
export function diffCommentAlerts(
  items: ListedComment[],
  previous: CommentAlertState | null,
  now = Date.now(),
  options: CommentAlertOptions = {},
): { alerts: CommentAlert[]; state: CommentAlertState } {
  const selfUsername = options.selfUsername ?? ''
  const watermark = previous?.watermark ?? ''
  const watermarkValue = timeValue(watermark)
  const threads: Record<string, ThreadAlertState> = { ...previous?.threads }
  const alerts: CommentAlert[] = []
  let newest = watermark
  let newestValue = watermarkValue

  for (const item of items) {
    const name = item.comment.metadata.name
    const created = creationTime(item)
    const createdValue = timeValue(created)
    if (created && createdValue > newestValue) {
      newest = created
      newestValue = createdValue
    }

    const isNewComment = Boolean(previous) && createdValue > watermarkValue
    if (isNewComment && !isSelfAuthored(item, selfUsername)) {
      const subject = commentSubjectTitle(item)
      const author = authorName(item)
      const text = plainText(item.comment.spec.raw || item.comment.spec.content || '')
      alerts.push({
        title: item.comment.spec.approved ? `${author} 评论了《${subject}》` : `待审核评论 · 《${subject}》`,
        body: text.length > 50 ? `${text.slice(0, 50)}…` : text || author,
        tag: `foreground-comment-${name}`,
      })
    }

    const status = item.comment.status
    const prev = threads[name]
    const pendingNow = Number(status?.pendingReplyCount ?? 0)
    const lastNow = typeof status?.lastReplyTime === 'string' ? status.lastReplyTime : ''
    const lastNowValue = timeValue(lastNow)
    // 没有上一轮线程状态时，以评论水位线作为回复基线，避免旧回复被误报成新回复。
    const lastPrevValue = prev ? timeValue(prev.lastReplyTime) : watermarkValue
    const hasNewReply = Boolean(previous) && !isNewComment && (
      (prev !== undefined && pendingNow > prev.pendingReplyCount) || lastNowValue > lastPrevValue
    )
    if (hasNewReply && !options.selfReplyThreads?.has(name)) {
      alerts.push({
        title: `《${commentSubjectTitle(item)}》有新回复`,
        body: pendingNow > 0 ? `${pendingNow} 条待审核回复待处理` : '打开评论页查看新回复',
        tag: `foreground-reply-${name}`,
      })
    }

    if (name) {
      threads[name] = { pendingReplyCount: pendingNow, lastReplyTime: lastNow }
    }
  }

  // 只保留近期线程状态，防止长期运行时无限增长；当前页涉及的线程始终保留。
  const currentNames = new Set(items.map((item) => item.comment.metadata.name))
  let threadCount = Object.keys(threads).length
  for (const name of Object.keys(threads)) {
    if (threadCount <= MAX_THREAD_STATES) break
    if (!currentNames.has(name)) {
      delete threads[name]
      threadCount -= 1
    }
  }

  let collapsed = alerts
  if (collapsed.length > MAX_ALERTS_PER_POLL) {
    const rest = collapsed.length - (MAX_ALERTS_PER_POLL - 1)
    collapsed = collapsed.slice(0, MAX_ALERTS_PER_POLL - 1)
    collapsed.push({
      title: '还有更多新消息',
      body: `点击查看其余 ${rest} 条新评论/回复`,
      tag: 'foreground-comments-summary',
    })
  }

  return {
    alerts: collapsed,
    state: {
      watermark: previous
        ? newest || watermark
        : timeValue(newest) > now ? newest : new Date(now).toISOString(),
      threads,
    },
  }
}

/**
 * 找出本轮「新增回复全部由自己发出」的评论串。
 * 回复作者不在评论列表里，只能在有新回复时额外读取回复列表；
 * 无法确认（接口失败或新增过多）时返回空集合，保持原提醒行为。
 */
async function collectSelfReplyThreads(
  items: ListedComment[],
  previous: CommentAlertState | null,
  settings: HaloSettings,
  selfUsername: string,
): Promise<Set<string>> {
  const result = new Set<string>()
  if (!previous || !selfUsername) return result
  for (const item of items) {
    const name = item.comment.metadata.name
    if (!name) continue
    const status = item.comment.status
    const lastNow = typeof status?.lastReplyTime === 'string' ? status.lastReplyTime : ''
    const prev = previous.threads[name]
    const lastPrev = prev ? prev.lastReplyTime : previous.watermark
    const pendingNow = Number(status?.pendingReplyCount ?? 0)
    const pendingPrev = Number(prev?.pendingReplyCount ?? 0)
    const advanced = timeValue(lastNow) > timeValue(lastPrev)
      || (prev !== undefined && pendingNow > pendingPrev)
    if (!advanced) continue
    try {
      const replies = await fetchCommentReplies(settings, name, 50)
      const fresh = replies.filter((reply) => timeValue(reply.time) > timeValue(lastPrev))
      if (fresh.length === 0 || fresh.length >= 50) continue
      const own = fresh.every((reply) => (
        reply.author.kind === 'User'
        && String(reply.author.name ?? '').trim().toLocaleLowerCase() === selfUsername.toLocaleLowerCase()
      ))
      if (own) result.add(name)
    } catch {
      // 无法确认时不跳过提醒，宁多提醒也不漏掉他人回复。
    }
  }
  return result
}

/**
 * 普通浏览器打开期间的前台轮询。页面重新可见时立即检查一次；
 * 请求失败保留上一轮状态，下一轮成功后继续比较，避免误报或重复提醒。
 */
export function startForegroundCommentAlerts(
  settings: HaloSettings,
  onAlert: (alert: CommentAlert) => void,
  intervalMs = POLL_INTERVAL_MS,
  selfUsername = '',
): () => void {
  let state: CommentAlertState | null = null
  let stopped = false
  let polling = false

  async function poll(): Promise<void> {
    if (stopped || polling || !settings.siteUrl || !settings.token) return
    polling = true
    try {
      const result = await fetchComments(settings, { page: 1, size: 30 })
      if (stopped) return
      const items = result.items ?? []
      const selfReplyThreads = await collectSelfReplyThreads(items, state, settings, selfUsername)
      if (stopped) return
      const next = diffCommentAlerts(items, state, Date.now(), { selfUsername, selfReplyThreads })
      state = next.state
      for (const alert of next.alerts) onAlert(alert)
    } catch {
      // 离线或接口临时失败时静默等待下一轮，不打断写作。
    } finally {
      polling = false
    }
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') void poll()
  }

  void poll()
  const timer = window.setInterval(() => { void poll() }, intervalMs)
  document.addEventListener('visibilitychange', onVisibilityChange)
  // 后台标签页的定时器会被浏览器节流，回到窗口时补查一次，避免提醒要等到下次轮询。
  window.addEventListener('focus', onVisibilityChange)
  return () => {
    stopped = true
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('focus', onVisibilityChange)
  }
}
