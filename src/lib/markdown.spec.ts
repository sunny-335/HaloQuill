// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { draftToMarkdown, markdownToDraft } from './markdown'

describe('Markdown 与 Halo 插件标签', () => {
  it('导出时保留链接卡片与文章组件标签', () => {
    const markdown = draftToMarkdown('标题', [
      '<p>前文</p>',
      '<hyperlink-card href="https://halo.run" target="_blank" theme="regular"></hyperlink-card>',
      '<xhhao-com-alert type="tip" title="提醒">提示内容</xhhao-com-alert>',
    ].join(''))
    expect(markdown).toContain('<hyperlink-card href="https://halo.run" target="_blank" theme="regular"></hyperlink-card>')
    expect(markdown).toContain('<xhhao-com-alert type="tip" title="提醒">提示内容</xhhao-com-alert>')
    // 控制台里的 KaTeX 标记不应整段写进 Markdown。
    expect(markdown).not.toContain('katex')
  })

  it('公式导出为 $ 语法', () => {
    const markdown = draftToMarkdown('标题', [
      '<p>公式 <span class="katex-inline" math-inline data-content="x^2"><span class="katex">x2</span></span></p>',
      '<div class="katex-block" math-display data-content="E = mc^2"><span class="katex">E</span></div>',
    ].join(''))
    expect(markdown).toContain('$x^2$')
    expect(markdown).toContain('$$\nE = mc^2\n$$')
    expect(markdown).not.toContain('data-content')
  })

  it('导入 Markdown 时保留自定义标签', () => {
    const { html } = markdownToDraft('# 标题\n\n<hyperlink-card href="https://halo.run"></hyperlink-card>\n')
    expect(html).toContain('hyperlink-card')
  })
})
