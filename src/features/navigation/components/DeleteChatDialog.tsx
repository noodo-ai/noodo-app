import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Conversation } from '../../assistant/types'

export interface DeleteChatDialogProps {
  chat: Conversation
  blocked: boolean
  onConfirm: (id: string) => boolean
  onClose: () => void
}

export function DeleteChatDialog({ chat, blocked, onConfirm, onClose }: DeleteChatDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current!
    const trigger = document.activeElement as HTMLElement | null
    dialog.showModal()
    cancelRef.current?.focus()
    return () => {
      dialog.close()
      if (trigger?.isConnected && !trigger.closest('[inert]')) trigger.focus()
      else {
        const next = [...document.querySelectorAll<HTMLButtonElement>('.recent-chat-open, .nav-item-new-chat, .sidebar-toggle, .workspace-header .brand-button')]
          .find((button) => !button.closest('[inert]') && button.getClientRects().length > 0 && button.getAttribute('aria-hidden') !== 'true')
        next?.focus()
      }
    }
  }, [])

  return createPortal(
    <dialog
      ref={dialogRef}
      className="delete-chat-dialog"
      aria-labelledby="delete-chat-title"
      aria-describedby="delete-chat-description"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2 id="delete-chat-title">Delete chat?</h2>
      <p id="delete-chat-description">Delete <strong>{chat.title}</strong> and its messages from this session?</p>
      {blocked && <p className="scope-note" role="status">Wait for the response to finish before deleting this chat.</p>}
      <div className="delete-chat-actions">
        <button ref={cancelRef} type="button" onClick={onClose}>Cancel</button>
        <button className="delete-chat-confirm" type="button" disabled={blocked} onClick={() => { if (onConfirm(chat.id)) onClose() }}>
          Delete
        </button>
      </div>
    </dialog>,
    document.body,
  )
}
