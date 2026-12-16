/**
 * 自动刷新的次数与时间窗口策略（纯函数，便于单元测试）。
 *
 * 目的：部署新版本后尽快切过去，同时保证任何异常情况都不会出现刷新循环。
 * 规则：
 * - 同一构建在 30 分钟窗口内最多自动刷新 2 次（第一次正常刷新，第二次清缓存重来）；
 * - 两次尝试之间至少间隔 15 秒，避免连续闪屏；
 * - 连续 2 次刷新后构建号仍未变化，判定为自动更新无效，只提示用户手动处理；
 * - 失败计数按构建号独立，出现更新的版本后重新开始。
 */

/** 同一构建在窗口内最多自动刷新次数。 */
export const MAX_AUTO_REFRESH = 2
/** 尝试次数统计窗口。 */
export const ATTEMPT_WINDOW_MS = 30 * 60 * 1000
/** 两次自动刷新之间的最小间隔。 */
export const MIN_ATTEMPT_GAP_MS = 15 * 1000
/** 连续失败（刷新后构建号仍未变化）达到该值后放弃自动刷新。 */
export const MAX_REFRESH_FAILURES = 2
/** 放弃记录的保留时间：超过后允许再次尝试（例如用户重新打开应用）。 */
export const BLOCK_TTL_MS = 60 * 60 * 1000

/** 跨页面刷新保留的自动刷新记录。 */
export interface AutoRefreshState {
  /** 每次自动刷新尝试的时间戳。 */
  attempts: number[]
  /** 最近一次尝试切到的目标构建号。 */
  targetBuildId: string | null
  /** 针对该构建号连续失败（刷新后构建号未变化）的次数。 */
  failures: number
  /** 已放弃自动刷新的构建号。 */
  blockedBuildId: string | null
  /** 放弃时间。 */
  blockedAt: number
}

export function emptyAutoRefreshState(): AutoRefreshState {
  return { attempts: [], targetBuildId: null, failures: 0, blockedBuildId: null, blockedAt: 0 }
}

/** 容错解析持久化记录：字段缺失或类型不对时回退到空记录。 */
export function parseAutoRefreshState(raw: string | null | undefined): AutoRefreshState {
  if (!raw) return emptyAutoRefreshState()
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return emptyAutoRefreshState()
  }
  if (!data || typeof data !== 'object') return emptyAutoRefreshState()
  const record = data as Record<string, unknown>
  const attempts = Array.isArray(record.attempts)
    ? record.attempts.filter((at): at is number => typeof at === 'number' && Number.isFinite(at))
    : []
  return {
    attempts,
    targetBuildId: typeof record.targetBuildId === 'string' ? record.targetBuildId : null,
    failures: typeof record.failures === 'number' && record.failures > 0 ? record.failures : 0,
    blockedBuildId: typeof record.blockedBuildId === 'string' ? record.blockedBuildId : null,
    blockedAt: typeof record.blockedAt === 'number' ? record.blockedAt : 0,
  }
}

function attemptsInWindow(state: AutoRefreshState, now: number): number[] {
  return state.attempts.filter((at) => at <= now && now - at < ATTEMPT_WINDOW_MS)
}

/** 窗口内的自动刷新次数。 */
export function attemptCount(state: AutoRefreshState, now: number): number {
  return attemptsInWindow(state, now).length
}

/** 该构建是否已被标记为「自动更新无效」。 */
export function isAutoRefreshBlocked(state: AutoRefreshState, buildId: string, now: number): boolean {
  if (!buildId || state.blockedBuildId !== buildId) return false
  return now - state.blockedAt < BLOCK_TTL_MS
}

/** 是否应该放弃自动刷新，改为提示用户手动处理。 */
export function shouldGiveUpAutoRefresh(state: AutoRefreshState, buildId: string, now: number): boolean {
  if (!buildId) return true
  if (isAutoRefreshBlocked(state, buildId, now)) return true
  if (state.targetBuildId === buildId && state.failures >= MAX_REFRESH_FAILURES) return true
  return attemptCount(state, now) >= MAX_AUTO_REFRESH
}

/** 现在是否允许自动刷新（还需未跳过最小间隔）。 */
export function canAutoRefresh(state: AutoRefreshState, buildId: string, now: number): boolean {
  if (shouldGiveUpAutoRefresh(state, buildId, now)) return false
  const attempts = attemptsInWindow(state, now)
  const last = attempts[attempts.length - 1]
  return !(typeof last === 'number' && now - last < MIN_ATTEMPT_GAP_MS)
}

/** 记录一次自动刷新尝试。 */
export function markAutoRefreshAttempt(state: AutoRefreshState, buildId: string, now: number): AutoRefreshState {
  const sameTarget = state.targetBuildId === buildId
  return {
    ...state,
    attempts: [...attemptsInWindow(state, now), now],
    targetBuildId: buildId,
    // 切换目标构建号后重新计数，避免旧版本的失败记录拖累新版本。
    failures: sameTarget ? state.failures : 0,
  }
}

/** 记录一次失败：刷新后构建号仍是旧的。 */
export function markAutoRefreshFailure(state: AutoRefreshState, buildId: string, now: number): AutoRefreshState {
  const failures = (state.targetBuildId === buildId ? state.failures : 0) + 1
  const blocked = failures >= MAX_REFRESH_FAILURES
  return {
    ...state,
    targetBuildId: buildId,
    failures,
    blockedBuildId: blocked ? buildId : state.blockedBuildId,
    blockedAt: blocked ? now : state.blockedAt,
  }
}

/** 直接标记该构建不再自动刷新。 */
export function markAutoRefreshBlocked(state: AutoRefreshState, buildId: string, now: number): AutoRefreshState {
  return { ...state, blockedBuildId: buildId, blockedAt: now }
}

/** 更新成功：清空所有计数与放弃记录。 */
export function markAutoRefreshSuccess(): AutoRefreshState {
  return emptyAutoRefreshState()
}
