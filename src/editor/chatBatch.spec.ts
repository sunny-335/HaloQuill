import { describe, expect, it } from 'vitest'
import { formatChatBatch, parseChatBatch } from './chatBatch'
import type { ContentWidgetItemData } from './contentWidgetItems'

describe('聊天组件批量编辑', () => {
  it('按人物、消息、系统消息三段格式生成消息', () => {
    const result = parseChatBatch([
      '人物',
      '小明,小明,https://a.test/a.png,作者',
      '小明,0,你好呀',
      '小明,1,欢迎使用文章组件',
      'sy,小明 加入了群聊',
    ].join('\n'))

    expect(result.warnings).toEqual([])
    expect(result.characters).toBe(1)
    expect(result.messages).toBe(3)
    expect(result.systemMessages).toBe(1)

    expect(result.items[0].attrs).toMatchObject({
      name: '小明',
      avatar: 'https://a.test/a.png',
      badge: '作者',
    })
    expect(result.items[0].html).toBe('你好呀')
    expect(result.items[0].attrs.self).toBeUndefined()
    expect(result.items[1].attrs.self).toBe('true')
    expect(result.items[2].attrs.system).toBe('true')
    expect(result.items[2].html).toBe('小明 加入了群聊')
  })

  it('兼容中文逗号、竖线、分号与制表符', () => {
    const result = parseChatBatch([
      '小A｜小A｜https://a.test/a.png｜作者',
      '小A\t1\t你好，世界',
      '小B；小B；https://a.test/b.png；读者',
      '小B;否;换个分隔符',
    ].join('\n'))

    expect(result.items).toHaveLength(2)
    expect(result.items[0].attrs.self).toBe('true')
    // 消息内容里的逗号必须保留。
    expect(result.items[0].html).toBe('你好，世界')
    expect(result.items[1].attrs.self).toBeUndefined()
  })

  it('允许消息写在人物定义之前', () => {
    const result = parseChatBatch([
      '小明,1,先说话',
      '小明,小明,https://a.test/a.png,作者',
    ].join('\n'))

    expect(result.items).toHaveLength(1)
    expect(result.items[0].attrs).toMatchObject({
      name: '小明',
      avatar: 'https://a.test/a.png',
      badge: '作者',
      self: 'true',
    })
  })

  it('忽略空行、注释、表头与 Markdown 表格分隔线', () => {
    const result = parseChatBatch([
      '# 人物表',
      'ID,昵称,头像,徽标',
      '|---|---|---|',
      '',
      '小明,小明',
      '// 消息',
      '小明,0,你好',
    ].join('\n'))

    expect(result.items).toHaveLength(1)
    expect(result.items[0].html).toBe('你好')
    expect(result.skipped).toBe(1)
  })

  it('两段行在人物已定义时按消息处理', () => {
    const result = parseChatBatch([
      '小明,小明',
      '小明,你好',
    ].join('\n'))

    expect(result.characters).toBe(1)
    expect(result.items).toHaveLength(1)
    expect(result.items[0].html).toBe('你好')
  })

  it('人物字段顺序错位时仍能识别头像与徽标', () => {
    const result = parseChatBatch([
      '小明,https://a.test/a.png,小明,作者',
      '小明,1,你好',
    ].join('\n'))

    expect(result.items[0].attrs.avatar).toBe('https://a.test/a.png')
    expect(result.items[0].attrs.badge).toBe('作者')
    expect(result.items[0].attrs.name).toBe('小明')
  })

  it('去掉字段外层方括号', () => {
    const result = parseChatBatch([
      '[小明],[小明],[https://a.test/a.png],[作者]',
      '[小明],[1],[你好]',
    ].join('\n'))

    expect(result.items[0].attrs.avatar).toBe('https://a.test/a.png')
    expect(result.items[0].attrs.badge).toBe('作者')
    expect(result.items[0].attrs.self).toBe('true')
  })

  it('未定义人物时用 ID 兜底并给出提示', () => {
    const result = parseChatBatch('路人,1,你好')

    expect(result.items[0].attrs.name).toBe('路人')
    expect(result.warnings.some((warning) => warning.includes('路人'))).toBe(true)
  })

  it('系统消息可以与人物、消息混排', () => {
    const result = parseChatBatch([
      '小明,小明',
      'sy,开始聊天',
      '小明,1,你好',
      '系统消息:结束',
    ].join('\n'))

    expect(result.items.map((item) => item.html)).toEqual(['开始聊天', '你好', '结束'])
    expect(result.items[0].attrs.system).toBe('true')
    expect(result.items[2].attrs.system).toBe('true')
  })

  it('空文本没有消息也没有报错', () => {
    const result = parseChatBatch('   \n\n')
    expect(result.items).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it('分段格式支持省略头像、徽标和消息里的分隔符', () => {
    const result = parseChatBatch([
      '# 人物',
      'a,小明',
      'b,小红,读者',
      'c,小刚,,作者',
      '# 消息',
      'a,0,你好',
      'b,1,欢迎',
      'c,0,最后的逗号, 保留',
      'sy,结束',
    ].join('\n'))

    expect(result.characters).toBe(3)
    expect(result.messages).toBe(4)
    expect(result.warnings).toEqual([])
    expect(result.items[0].attrs).toMatchObject({ name: '小明' })
    expect(result.items[0].attrs.avatar).toBeUndefined()
    expect(result.items[0].attrs.badge).toBeUndefined()
    expect(result.items[1].attrs).toMatchObject({ name: '小红', badge: '读者' })
    expect(result.items[2].attrs).toMatchObject({ name: '小刚', badge: '作者' })
    expect(result.items[2].attrs.avatar).toBeUndefined()
    expect(result.items[2].html).toBe('最后的逗号, 保留')
    expect(result.items[3].attrs.system).toBe('true')
    expect(result.items[3].html).toBe('结束')
  })

  it('回填文本能把现有消息原样解析回来', () => {
    const items: ContentWidgetItemData[] = [
      { attrs: { name: '小明', avatar: 'https://a.test/a.png', badge: '作者' }, html: '你好，世界' },
      {
        attrs: { name: '小明', avatar: 'https://a.test/a.png', badge: '作者', self: 'true' },
        html: '欢迎，<strong>朋友</strong>',
      },
      { attrs: { system: 'true' }, html: '小明 加入了群聊' },
      { attrs: { name: '小红', badge: '读者' }, html: '大家好' },
    ]

    const text = formatChatBatch(items)
    expect(text).toContain('# 人物')
    expect(text).toContain('小明,小明,https://a.test/a.png,作者')
    expect(text).toContain('小红,小红,,读者')
    expect(parseChatBatch(text).items).toEqual(items)
  })

  it('昵称包含分隔符时用引号回填且不丢内容', () => {
    const items = [{ attrs: { name: '小明, 作者' }, html: '你好' }]
    const text = formatChatBatch(items)

    expect(text).toContain('"小明, 作者"')
    expect(parseChatBatch(text).items[0].attrs.name).toBe('小明, 作者')
  })

  it('名为 sy 的人物不会被误判为系统消息', () => {
    const items = [{ attrs: { name: 'sy' }, html: '我不是系统消息' }]
    const result = parseChatBatch(formatChatBatch(items))

    expect(result.systemMessages).toBe(0)
    expect(result.items[0].attrs.name).toBe('sy')
    expect(result.items[0].html).toBe('我不是系统消息')
  })
})
