import { useLayoutEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { markIncomingText } from '../markIncomingText'

export function AssistantMarkdown({ text, visible = true }: { text: string; visible?: boolean }) {
  const content = useRef<HTMLDivElement>(null)
  const [stream, setStream] = useState({ text, visible, starts: [] as number[] })
  if (text !== stream.text || visible !== stream.visible) {
    const starts = visible && stream.visible && text.startsWith(stream.text)
      ? [...stream.starts, stream.text.length]
      : []
    setStream({ text, visible, starts })
  }

  const latestStart = stream.starts.at(-1)
  useLayoutEffect(() => {
    if (latestStart === undefined || document.hidden || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return
    content.current?.querySelectorAll(`[data-answer-chunk="${latestStart}"]`).forEach(element => {
      element.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' })
    })
  }, [latestStart])

  if (!text) return null

  return (
    <div ref={content} className="assistant-text">
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={stream.starts.length ? [[markIncomingText, text, stream.starts]] : undefined}
        components={{
          table: ({ children }) => (
            <div className="markdown-table-wrap">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  )
}
