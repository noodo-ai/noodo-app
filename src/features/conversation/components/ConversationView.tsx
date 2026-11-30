import { useEffect, useRef } from 'react'
import { AssistantMarkdown } from './AssistantMarkdown'
import { MessageActions } from './MessageActions'
import { useConversationResizeScroll } from '../hooks/useConversationResizeScroll'
import type { ChatTurn } from '../../assistant/types'

export function ConversationView({ turns, visible }: { turns: ChatTurn[]; visible: boolean }) {
  const bottom = useRef<HTMLDivElement>(null)
  const last = turns.at(-1)
  const messagesRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  useConversationResizeScroll(messagesRef, contentRef)
  useEffect(() => {
    if (visible) bottom.current?.scrollIntoView?.({ block: 'nearest' })
  }, [visible, last?.id])

  return (
    <div ref={messagesRef} className="messages" aria-label="Conversation messages">
      <div ref={contentRef} className="messages-content">
        {turns.map((turn) => (
          <div key={turn.id}>
            <div className="message-pair user-message">
              <div className="message-content">
                <span>{turn.prompt}</span>
                <MessageActions text={turn.prompt} createdAt={turn.startedAt} />
              </div>
            </div>
            <div className="message-pair assistant-message">
              <div className="assistant-body message-content">
                {turn.status === 'responding' && !turn.answer && <p role="status" className="scope-note">Responding…</p>}
                {turn.status === 'stopped' && <p role="status" className="scope-note">Response stopped.</p>}
                {turn.status === 'failed' && <p role="status" className="scope-note">{turn.answer && 'Incomplete response · '}{turn.error}</p>}
                {turn.answer && <AssistantMarkdown text={turn.answer} />}
                {turn.answer && turn.completedAt !== undefined &&
                  <MessageActions text={turn.answer} createdAt={turn.completedAt} />}
              </div>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
    </div>
  )
}
