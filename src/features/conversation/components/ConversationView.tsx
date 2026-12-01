import { useEffect, useRef, type RefObject } from 'react'
import { AssistantMarkdown } from './AssistantMarkdown'
import { MessageActions } from './MessageActions'
import { useConversationResizeScroll } from '../hooks/useConversationResizeScroll'
import { ResourceChip } from '../../resources/components/ResourceChip'
import { ResourceResults, type ResourceActions } from '../../resources/components/ResourceResults'
import type { createEvaluator } from '../../resources/evaluate'
import type { Board } from '../../resources/types'
import type { ChatTurn } from '../../assistant/types'

export function ConversationView({ turns, visible, board, evaluator, resourceActions, onDecide, messagesRef, enteringTurnId, onEntranceEnd }: {
  turns: ChatTurn[]
  visible: boolean
  board: Board
  evaluator: ReturnType<typeof createEvaluator>
  resourceActions: ResourceActions
  onDecide: (id: string, apply: boolean) => void
  messagesRef: RefObject<HTMLDivElement | null>
  enteringTurnId: string | undefined
  onEntranceEnd: (id: string) => void
}) {
  const bottom = useRef<HTMLDivElement>(null)
  const last = turns.at(-1)
  const contentRef = useRef<HTMLDivElement>(null)
  useConversationResizeScroll(messagesRef, contentRef)
  useEffect(() => {
    if (!bottom.current?.closest('[hidden]')) bottom.current?.scrollIntoView?.({ block: 'nearest' })
  }, [last?.id])

  return (
    <div ref={messagesRef} className="messages" role="region" aria-label="Conversation messages" tabIndex={0}>
      <div ref={contentRef} className="messages-content">
        {turns.map((turn) => {
          const references = turn.referenceIds?.map(id => board.items[id]).filter(Boolean) ?? []
          const entering = turn.id === enteringTurnId
          return (
            <div key={turn.id}>
              <div className="message-pair user-message">
                <div className="message-content">
                  <div className={entering ? 'user-message-bubble entering' : 'user-message-bubble'}
                    onAnimationEnd={entering ? event => {
                      if (event.target === event.currentTarget) onEntranceEnd(turn.id)
                    } : undefined}>
                    {!!references.length && <div className="message-references" role="group" aria-label="Referenced resources">
                      {references.map(resource => <ResourceChip key={resource.id} resource={resource} onPreview={resourceActions.preview} />)}
                    </div>}
                    <div className="user-message-prompt">{turn.prompt}</div>
                  </div>
                  <MessageActions text={turn.prompt} createdAt={turn.startedAt} />
                </div>
              </div>
              <div className="message-pair assistant-message">
                <div className="assistant-body message-content">
                  {turn.status === 'responding' && !turn.answer && (
                    <p role="status" className="scope-note">Thinking<span className="thinking-dots" aria-hidden="true">...</span></p>
                  )}
                  {turn.status === 'stopped' && <p role="status" className="scope-note">Response stopped.</p>}
                  {turn.status === 'failed' && <p role="status" className="scope-note">{turn.answer && 'Incomplete response · '}{turn.error}</p>}
                  <AssistantMarkdown text={turn.answer} visible={visible} />
                  <ResourceResults turn={turn} board={board} evaluator={evaluator}
                    actions={resourceActions} onDecide={onDecide} />
                  {turn.answer && turn.completedAt !== undefined &&
                    <MessageActions text={turn.answer} createdAt={turn.completedAt} />}
                </div>
              </div>
            </div>
          )
        })}
        <div ref={bottom} />
      </div>
    </div>
  )
}
