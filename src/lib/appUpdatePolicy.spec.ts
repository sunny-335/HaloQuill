import { describe, expect, it } from 'vitest'
import {
  ATTEMPT_WINDOW_MS,
  MIN_ATTEMPT_GAP_MS,
  canAutoRefresh,
  emptyAutoRefreshState,
  markAutoRefreshAttempt,
  markAutoRefreshBlocked,
  markAutoRefreshFailure,
  markAutoRefreshSuccess,
  parseAutoRefreshState,
  shouldGiveUpAutoRefresh,
} from './appUpdatePolicy'

const NOW = 1_700_000_000_000

describe('parseAutoRefreshState', () => {
  it('空值或坏数据回退到空记录', () => {
    expect(parseAutoRefreshState(null)).toEqual(emptyAutoRefreshState())
    expect(parseAutoRefreshState('not-json')).toEqual(emptyAutoRefreshState())
    expect(parseAutoRefreshState('{"attempts":"x","failures":-1}')).toEqual(emptyAutoRefreshState())
  })

  it('保留合法记录', () => {
    const state = parseAutoRefreshState(JSON.stringify({ attempts: [1, 2], targetBuildId: 'b', failures: 1, blockedBuildId: null, blockedAt: 0 }))
    expect(state.attempts).toEqual([1, 2])
    expect(state.targetBuildId).toBe('b')
    expect(state.failures).toBe(1)
  })
})

describe('canAutoRefresh', () => {
  it('首次检测到新构建时允许刷新', () => {
    expect(canAutoRefresh(emptyAutoRefreshState(), 'build-1', NOW)).toBe(true)
  })

  it('刚刷新过需要等待最小间隔', () => {
    const state = markAutoRefreshAttempt(emptyAutoRefreshState(), 'build-1', NOW)
    expect(canAutoRefresh(state, 'build-1', NOW + 1000)).toBe(false)
    expect(canAutoRefresh(state, 'build-1', NOW + MIN_ATTEMPT_GAP_MS)).toBe(true)
  })

  it('窗口内尝试次数用尽后放弃自动刷新', () => {
    let state = markAutoRefreshAttempt(emptyAutoRefreshState(), 'build-1', NOW)
    state = markAutoRefreshAttempt(state, 'build-1', NOW + 60_000)
    expect(canAutoRefresh(state, 'build-1', NOW + 120_000)).toBe(false)
    expect(shouldGiveUpAutoRefresh(state, 'build-1', NOW + 120_000)).toBe(true)
  })

  it('超出窗口的旧尝试不再计数', () => {
    const state = markAutoRefreshAttempt(emptyAutoRefreshState(), 'build-1', NOW)
    expect(canAutoRefresh(state, 'build-1', NOW + ATTEMPT_WINDOW_MS + 1)).toBe(true)
  })

  it('连续失败后只放弃该构建，新构建不受失败记录影响', () => {
    let state = markAutoRefreshFailure(emptyAutoRefreshState(), 'build-1', NOW)
    state = markAutoRefreshFailure(state, 'build-1', NOW + 1000)
    expect(shouldGiveUpAutoRefresh(state, 'build-1', NOW + 2000)).toBe(true)
    expect(canAutoRefresh(state, 'build-2', NOW + 2000)).toBe(true)
  })

  it('主动放弃的构建在有效期内不再自动刷新', () => {
    const state = markAutoRefreshBlocked(emptyAutoRefreshState(), 'build-1', NOW)
    expect(canAutoRefresh(state, 'build-1', NOW + 1000)).toBe(false)
  })

  it('更新成功后记录被清空', () => {
    const state = markAutoRefreshSuccess()
    expect(state).toEqual(emptyAutoRefreshState())
    expect(canAutoRefresh(state, 'build-3', NOW)).toBe(true)
  })
})
