// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  createWidgetItem,
  parseWidgetItems,
  serializeWidgetItems,
  widgetItemTitle,
} from './contentWidgetItems'
import { findContentWidget } from './contentWidgetCatalog'
import { renderContentWidgetPreview } from './contentWidgetPreview'

function listOf(tag: string) {
  const config = findContentWidget(tag)?.list
  if (!config) throw new Error(`组件 ${tag} 没有列表配置`)
  return config
}

describe('文章组件子项解析与序列化', () => {
  it('逐条解析聊天消息并保留未知属性', () => {
    const html = '<xhhao-com-chat-item name="小明" avatar="https://a.test/1.png" badge="作者" data-extra="kept">你好</xhhao-com-chat-item><xhhao-com-chat-item name="我" self>欢迎</xhhao-com-chat-item>'
    const items = parseWidgetItems(listOf('xhhao-com-chat'), html)
    expect(items).toHaveLength(2)
    expect(items[0].attrs.name).toBe('小明')
    expect(items[0].attrs['data-extra']).toBe('kept')
    expect(items[1].attrs.self).toBe('')
    expect(items[1].html).toBe('欢迎')
  })

  it('写回聊天消息时布尔属性与内容保持可用', () => {
    const config = listOf('xhhao-com-chat')
    const html = serializeWidgetItems(config, [
      { attrs: { name: '我', self: 'true' }, html: '你好' },
      { attrs: { name: '小明', system: 'true' }, html: '加入了群聊' },
    ]).html
    expect(html).toContain('<xhhao-com-chat-item name="我" self="true">你好</xhhao-com-chat-item>')
    expect(html).toContain('<xhhao-com-chat-item name="小明" system="true">加入了群聊</xhhao-com-chat-item>')
    const reparsed = parseWidgetItems(config, html)
    expect(reparsed.map((item) => item.html)).toEqual(['你好', '加入了群聊'])
  })

  it('标签页标题同步到 tabs 属性且不写进面板', () => {
    const config = listOf('xhhao-com-tab')
    const html = '<xhhao-com-tab-panel>一</xhhao-com-tab-panel><xhhao-com-tab-panel>二</xhhao-com-tab-panel>'
    const items = parseWidgetItems(config, html, { tabs: '介绍,示例' })
    expect(items.map((item) => item.attrs.title)).toEqual(['介绍', '示例'])
    items[0].attrs.title = '概览'
    const result = serializeWidgetItems(config, items)
    expect(result.attrs.tabs).toBe('概览,示例')
    expect(result.html).not.toContain('title=')
    expect(result.html).toContain('<xhhao-com-tab-panel>一</xhhao-com-tab-panel>')
  })

  it('卡片列表使用 ul/li 包裹', () => {
    const config = listOf('xhhao-com-card-list')
    const result = serializeWidgetItems(config, [
      { attrs: {}, html: '卡片一' },
      { attrs: {}, html: '卡片二' },
    ])
    expect(result.html).toBe('<ul><li>卡片一</li><li>卡片二</li></ul>')
    expect(parseWidgetItems(config, result.html)).toHaveLength(2)
  })

  it('新建子项使用默认值与默认内容', () => {
    const item = createWidgetItem(listOf('xhhao-com-chat'))
    expect(item.attrs.name).toBe('我')
    expect(item.html).toBe('这里写消息内容。')
  })

  it('子项标题优先属性，其次内容文本', () => {
    expect(widgetItemTitle({ attrs: { title: '第一步' }, html: '' })).toBe('第一步')
    expect(widgetItemTitle({ attrs: {}, html: '<p>这是一段很长很长很长的任务内容</p>' }))
      .toBe('这是一段很长很长很长的任务内容')
  })
})

describe('文章组件预览', () => {
  it('提示框内联样式带图标与正文', () => {
    const html = renderContentWidgetPreview('xhhao-com-alert', { type: 'tip', title: '提醒' }, '这里写提示内容。')
    expect(html).toContain('cw-alert')
    expect(html).toContain('提醒')
    expect(html).toContain('这里写提示内容。')
    expect(html).toContain('<svg')
  })

  it('聊天预览按自己 / 系统消息区分样式', () => {
    const html = renderContentWidgetPreview('xhhao-com-chat', {}, [
      '<xhhao-com-chat-item name="小明">你好</xhhao-com-chat-item>',
      '<xhhao-com-chat-item name="我" self>欢迎</xhhao-com-chat-item>',
      '<xhhao-com-chat-item system>加入了群聊</xhhao-com-chat-item>',
    ].join(''))
    expect(html).toContain('cw-chat-row--self')
    expect(html).toContain('cw-chat-bubble')
    expect(html).toContain('cw-chat-system')
  })

  it('过滤正文中的脚本与事件属性', () => {
    const html = renderContentWidgetPreview('xhhao-com-alert', { type: 'info' }, '<script>alert(1)</script><img src="x" onerror="alert(1)">')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
  })

  it('不安全的链接不会渲染成可点击元素', () => {
    const html = renderContentWidgetPreview('xhhao-com-link-card', { href: 'javascript:alert(1)', preset: 'website' })
    expect(html).not.toContain('<a ')
    expect(html).not.toContain('href="javascript')
  })

  it('标签页预览只显示激活面板', () => {
    const html = renderContentWidgetPreview('xhhao-com-tab', { tabs: '介绍,示例', active: '2' }, [
      '<xhhao-com-tab-panel>第一个</xhhao-com-tab-panel>',
      '<xhhao-com-tab-panel>第二个</xhhao-com-tab-panel>',
    ].join(''))
    expect(html).toContain('cw-tab--active')
    expect(html).toContain('第二个')
    expect(html).toContain('cw-tab-panel--active')
  })
})
