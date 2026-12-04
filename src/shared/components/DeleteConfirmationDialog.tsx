import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface DeleteConfirmationDialogProps {
  title: string
  description: ReactNode
  blockedReason?: string
  onConfirm: () => void
  onClose: () => void
  focusFallback: () => void
}

export function DeleteConfirmationDialog({
  title, description, blockedReason, onConfirm, onClose, focusFallback,
}: DeleteConfirmationDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current!
    const trigger = document.activeElement
    dialog.showModal()
    cancelRef.current?.focus()
    return () => {
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected && !trigger.closest('[inert]')) {
        trigger.focus()
      } else {
        focusFallback()
      }
    }
  }, [focusFallback])

  return createPortal(
    <dialog
      ref={dialogRef}
      className="delete-confirmation-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{description}</p>
      {blockedReason && <p className="scope-note" role="status">{blockedReason}</p>}
      <div className="delete-confirmation-actions">
        <button ref={cancelRef} type="button" onClick={onClose}>Cancel</button>
        <button className="delete-confirmation-submit" type="button" disabled={!!blockedReason} onClick={onConfirm}>Delete</button>
      </div>
    </dialog>,
    document.body,
  )
}
