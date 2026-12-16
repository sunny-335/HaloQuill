// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { FormulaBlock, FormulaInline } from './math'
import { HyperlinkCard, HyperlinkInlineCard } from './hyperlinkCards'
import { ContentWidgetBlock, ContentWidgetInline } from './contentWidgets'

let editor: Editor | null = null

function roundTrip(html: string): string {
  editor = new Editor({
    element: document.createElement('div'),
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      FormulaInline,
      FormulaBlock,
      HyperlinkCard,
      HyperlinkInlineCard,
      ContentWidgetBlock,
      ContentWidgetInline,
    ],
    content: html,
  })
  return editor.getHTML()
}

afterEach(() => {
  editor?.destroy()
  editor = null
})

describe('Halo 编辑器插件 HTML 往返', () => {
  it('保留块级与行内链接卡片', () => {
    const html = roundTrip([
      '<hyperlink-card href="https://halo.run" target="_blank" theme="small"></hyperlink-card>',
      '<p>行内 <hyperlink-inline-card href="https://halo.run" target="_blank"></hyperlink-inline-card> 结束</p>',
    ].join(''))
    expect(html).toContain('<hyperlink-card href="https://halo.run" target="_blank" theme="small"></hyperlink-card>')
    expect(html).toContain('<hyperlink-inline-card href="https://halo.run" target="_blank"></hyperlink-inline-card>')
  })

  it('解析并重新渲染 KaTeX 公式', () => {
    const html = roundTrip([
      '<div class="katex-block" math-display data-content="E = mc^2"></div>',
      '<p>公式 <span class="katex-inline" math-inline data-content="a^2+b^2=c^2"></span></p>',
    ].join(''))
    expect(html).toContain('math-display')
    expect(html).toContain('data-content="E = mc^2"')
    expect(html).toContain('math-inline')
    expect(html).toContain('data-content="a^2+b^2=c^2"')
    // KaTeX 实际渲染结果应写回正文，主题无需再执行脚本也能显示。
    expect(html).toContain('katex')
  })

  it('从 annotation 兜底读取公式源码', () => {
    const html = roundTrip('<p><span class="katex-inline" math-inline><span class="katex"><annotation>\\frac{1}{2}</annotation></span></span></p>')
    expect(html).toContain('data-content="\\frac{1}{2}"')
  })

  it('保留文章组件的属性、未知属性与内部 HTML', () => {
    const html = roundTrip('<xhhao-com-alert type="warning" title="注意" data-extra="kept">这里写警告内容。</xhhao-com-alert>')
    expect(html).toContain('<xhhao-com-alert')
    expect(html).toContain('type="warning"')
    expect(html).toContain('title="注意"')
    expect(html).toContain('data-extra="kept"')
    expect(html).toContain('这里写警告内容。')
  })

  it('块级文章组件内的嵌套标签原样保留', () => {
    const html = roundTrip('<xhhao-com-tab tabs="介绍,示例" active="1"><xhhao-com-tab-panel>一</xhhao-com-tab-panel><xhhao-com-tab-panel>二</xhhao-com-tab-panel></xhhao-com-tab>')
    expect(html).toContain('<xhhao-com-tab-panel>一</xhhao-com-tab-panel>')
    expect(html).toContain('<xhhao-com-tab-panel>二</xhhao-com-tab-panel>')
  })

  it('行内文章组件不会破坏段落', () => {
    const html = roundTrip('<p>徽标 <xhhao-com-badge type="info">Beta</xhhao-com-badge> 文本</p>')
    expect(html).toBe('<p>徽标 <xhhao-com-badge type="info">Beta</xhhao-com-badge> 文本</p>')
  })

  it('块级组件被包在段落里时也能保留', () => {
    const html = roundTrip('<p>前<xhhao-com-alert type="tip" title="提醒">提示内容</xhhao-com-alert>后</p>')
    expect(html).toContain('<xhhao-com-alert type="tip" title="提醒">提示内容</xhhao-com-alert>')
    expect(html).toContain('前')
    expect(html).toContain('后')
  })

  it('按位置更新属性后重新序列化', () => {
    roundTrip('<xhhao-com-progress label="进度" value="70" max="100"></xhhao-com-progress><p>正文</p>')
    expect(editor).not.toBeNull()
    const instance = editor as Editor
    const node = instance.state.doc.nodeAt(0)
    expect(node?.type.name).toBe('contentWidgetBlock')
    instance.view.dispatch(instance.state.tr.setNodeMarkup(0, undefined, {
      ...node?.attrs,
      attrs: { label: '进度', value: '90', max: '100' },
    }))
    expect(instance.getHTML()).toContain('value="90"')
  })

  it('插入空链接卡片后可以再写入链接', () => {
    const instance = new Editor({
      element: document.createElement('div'),
      extensions: [
        StarterKit.configure({ codeBlock: false }),
        HyperlinkCard,
        HyperlinkInlineCard,
      ],
      content: '<p>正文</p>',
    })
    editor = instance
    instance.chain().insertContent({ type: 'hyperlinkCard', attrs: { href: 'https://halo.run', target: '_blank', theme: 'grid' } }).run()
    expect(instance.getHTML()).toContain('<hyperlink-card href="https://halo.run" target="_blank" theme="grid"></hyperlink-card>')
  })
})
