// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { AssistantMarkdown } from './AssistantMarkdown'

it('renders answer headings, tables, emphasis, code and lists', () => {
  const html = renderToStaticMarkup(
    <AssistantMarkdown
      text={
        '## Account positions\n\n**Account address:** `0x123`\n\n| Item | Status |\n| --- | --- |\n| Positions | No positions |\n\n- Default perpetuals'
      }
    />,
  )
  expect(html).toContain('<h2>Account positions</h2>')
  expect(html).toContain('<strong>Account address:</strong>')
  expect(html).toContain('<code>0x123</code>')
  expect(html).toContain('class="markdown-table-wrap"')
  expect(html).toContain('<th>Item</th>')
  expect(html).toContain('<td>No positions</td>')
  expect(html).toContain('<li>Default perpetuals</li>')
})

it('does not execute HTML or unsafe links from model output', () => {
  const html = renderToStaticMarkup(
    <AssistantMarkdown
      text={'<script>alert(1)</script>\n\n[link](javascript:alert%281%29)'}
    />,
  )
  expect(html).not.toContain('<script>')
  expect(html).not.toContain('href="javascript:')
})

it('fades only text appended while the conversation stays visible', () => {
  const animatedText: string[] = []
  const animate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element) { animatedText.push(this.textContent ?? '') },
  })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const view = render(<AssistantMarkdown text="Existing" />)
  try {
    view.rerender(<AssistantMarkdown text="Existing reply" />)
    view.rerender(<AssistantMarkdown text="Existing reply continues" visible={false} />)
    view.rerender(<AssistantMarkdown text="Existing reply continues" />)
    expect(view.container.textContent).toBe('Existing reply continues')
    expect(animatedText).toEqual([' reply'])

    view.rerender(<AssistantMarkdown text="Existing reply continues here." />)
    expect(view.container.textContent).toBe('Existing reply continues here.')
    expect(animatedText).toEqual([' reply', ' here.'])
  } finally {
    view.unmount()
    vi.unstubAllGlobals()
    if (animate) Object.defineProperty(Element.prototype, 'animate', animate)
    else Reflect.deleteProperty(Element.prototype, 'animate')
  }
})
