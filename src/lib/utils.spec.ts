import { describe, expect, it } from 'vitest'
import { hasDraftContent, normalizeLink, plainText } from './utils'

describe('hasDraftContent', () => {
  it('普通文字与媒体元素算有内容', () => {
    expect(hasDraftContent('', '<p>正文</p>')).toBe(true)
    expect(hasDraftContent('', '<figure data-type="image-block"><img src="a.png"></figure>')).toBe(true)
    expect(hasDraftContent('标题', '')).toBe(true)
  })

  it('只有插件块的草稿不能当成空草稿', () => {
    expect(hasDraftContent('', '<hyperlink-card href="https://halo.run" target="_blank" theme="regular"></hyperlink-card>')).toBe(true)
    expect(hasDraftContent('', '<p><span class="katex-inline" math-inline data-content="x^2"></span></p>')).toBe(true)
    expect(hasDraftContent('', '<xhhao-com-alert type="tip" title="提醒"></xhhao-com-alert>')).toBe(true)
  })

  it('空内容仍判为空', () => {
    expect(hasDraftContent('', '<p></p>')).toBe(false)
    expect(hasDraftContent('  ', '<p><br></p>')).toBe(false)
  })
})

describe('plainText / normalizeLink', () => {
  it('去掉标签并解码常见实体', () => {
    expect(plainText('<p>a &amp; b</p><p>c</p>')).toBe('a & b c')
  })

  it('补全缺少协议的链接', () => {
    expect(normalizeLink('example.com/a')).toBe('https://example.com/a')
    expect(normalizeLink('javascript:alert(1)')).toBe('')
  })

  it('只有协议的输入不算有效链接', () => {
    expect(normalizeLink('https://')).toBe('')
    expect(normalizeLink('mailto:')).toBe('')
    expect(normalizeLink('https://halo.run')).toBe('https://halo.run')
  })
})
