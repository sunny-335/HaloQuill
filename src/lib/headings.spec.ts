import { describe, expect, it } from 'vitest'
import { withHeadingIds } from './headings'

describe('withHeadingIds', () => {
  it('为标题补 id，重复标题追加序号', () => {
    expect(withHeadingIds('<h1>标题</h1><h2>标题</h2>')).toBe(
      '<h1 id="%E6%A0%87%E9%A2%98">标题</h1><h2 id="%E6%A0%87%E9%A2%98-1">标题</h2>',
    )
  })

  it('已有 id 的标题保持不动', () => {
    expect(withHeadingIds('<h2 id="custom">标题</h2>')).toBe('<h2 id="custom">标题</h2>')
  })

  it('不修改代码块与行内代码里的标题示例', () => {
    const html = '<pre><code><h1>示例</h1></code></pre><p><code><h2>示例</h2></code></p><h1>真标题</h1>'
    expect(withHeadingIds(html)).toBe(
      '<pre><code><h1>示例</h1></code></pre><p><code><h2>示例</h2></code></p><h1 id="%E7%9C%9F%E6%A0%87%E9%A2%98">真标题</h1>',
    )
  })

  it('标题内的行内标记参与文字提取', () => {
    expect(withHeadingIds('<h2><code>npm</code> 安装</h2>')).toBe('<h2 id="npm%20%E5%AE%89%E8%A3%85"><code>npm</code> 安装</h2>')
  })
})
