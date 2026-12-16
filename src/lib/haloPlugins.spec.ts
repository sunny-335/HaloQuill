import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseHaloPluginAvailability, readPluginCache } from './haloPlugins'

const memoryStorage = new Map<string, string>()

beforeEach(() => {
  memoryStorage.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => memoryStorage.get(key) ?? null,
    setItem: (key: string, value: string) => { memoryStorage.set(key, value) },
    removeItem: (key: string) => { memoryStorage.delete(key) },
    clear: () => { memoryStorage.clear() },
  })
})

function plugin(name: string, options: { enabled?: boolean; phase?: string; pluginName?: string; displayName?: string } = {}) {
  return {
    metadata: { name },
    spec: {
      enabled: options.enabled,
      pluginName: options.pluginName,
      displayName: options.displayName,
    },
    status: options.phase ? { phase: options.phase } : undefined,
  }
}

describe('Halo 插件检测', () => {
  it('识别已安装并启用的三个插件', () => {
    const result = parseHaloPluginAvailability({
      items: [
        plugin('plugin-content-widgets', { enabled: true, phase: 'STARTED', displayName: '文章组件' }),
        plugin('plugin-hyperlink-card', { enabled: true, phase: 'STARTED' }),
        plugin('plugin-kmath', { enabled: true, phase: 'STARTED' }),
      ],
    })

    expect(result).toEqual({ contentWidgets: true, hyperlinkCard: true, kmath: true })
  })

  it('未启用或启动失败的插件视为不可用', () => {
    const result = parseHaloPluginAvailability({
      items: [
        plugin('plugin-content-widgets', { enabled: false, phase: 'STOPPED' }),
        plugin('plugin-hyperlink-card', { enabled: true, phase: 'FAILED' }),
        plugin('plugin-kmath', { enabled: true, phase: 'STARTED' }),
      ],
    })

    expect(result).toEqual({ contentWidgets: false, hyperlinkCard: false, kmath: true })
  })

  it('没有 status 时按已启用处理，兼容旧接口', () => {
    const result = parseHaloPluginAvailability({
      items: [
        plugin('plugin-content-widgets', { enabled: true }),
        plugin('plugin-hyperlink-card', { enabled: true }),
        plugin('other-plugin', { enabled: true }),
      ],
    })

    expect(result).toEqual({ contentWidgets: true, hyperlinkCard: true, kmath: false })
  })

  it('按 pluginName 与 displayName 兜底匹配', () => {
    const result = parseHaloPluginAvailability({
      items: [
        plugin('custom-name', { pluginName: 'plugin-kmath', enabled: true }),
        plugin('another-plugin', { displayName: '超链接卡片', enabled: true }),
      ],
    })

    expect(result).toEqual({ contentWidgets: false, hyperlinkCard: true, kmath: true })
  })

  it('空插件列表表示三个功能都不可用', () => {
    expect(parseHaloPluginAvailability({ items: [] }))
      .toEqual({ contentWidgets: false, hyperlinkCard: false, kmath: false })
  })

  it('响应结构异常时返回 null，交给上层降级', () => {
    expect(parseHaloPluginAvailability(null)).toBeNull()
    expect(parseHaloPluginAvailability({})).toBeNull()
    expect(parseHaloPluginAvailability({ items: 'bad' })).toBeNull()
  })

  it('缓存按站点匹配且换站点后失效', () => {
    localStorage.setItem('haloquill-halo-plugins-v1', JSON.stringify({
      siteUrl: 'https://halo.example.com',
      checkedAt: Date.now(),
      plugins: { contentWidgets: true, hyperlinkCard: false, kmath: true },
    }))

    expect(readPluginCache('https://halo.example.com/')?.plugins).toEqual({
      contentWidgets: true,
      hyperlinkCard: false,
      kmath: true,
    })
    expect(readPluginCache('https://another.example.com')).toBeNull()
  })

  it('过期或损坏的缓存不会被使用', () => {
    localStorage.setItem('haloquill-halo-plugins-v1', JSON.stringify({
      siteUrl: 'https://halo.example.com',
      checkedAt: Date.now() - 25 * 60 * 60 * 1000,
      plugins: { contentWidgets: true, hyperlinkCard: true, kmath: true },
    }))
    expect(readPluginCache('https://halo.example.com')).toBeNull()

    localStorage.setItem('haloquill-halo-plugins-v1', '{bad json')
    expect(readPluginCache('https://halo.example.com')).toBeNull()
  })
})
