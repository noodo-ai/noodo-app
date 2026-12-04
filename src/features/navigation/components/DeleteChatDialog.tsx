import { DeleteConfirmationDialog } from '../../../shared/components/DeleteConfirmationDialog'
import type { Conversation } from '../../assistant/types'

export interface DeleteChatDialogProps {
  chat: Conversation
  blocked: boolean
  onConfirm: (id: string) => boolean
  onClose: () => void
}

function focusChatNavigation() {
  const next = [...document.querySelectorAll<HTMLButtonElement>('.recent-chat-open, .nav-item-new-chat, .sidebar-toggle, .workspace-header .brand-button')]
    .find(button => !button.closest('[inert]') && button.getClientRects().length > 0 && button.getAttribute('aria-hidden') !== 'true')
  next?.focus()
}

export function DeleteChatDialog({ chat, blocked, onConfirm, onClose }: DeleteChatDialogProps) {
  return (
    <DeleteConfirmationDialog
      title="Delete chat?"
      description={<>Delete <strong>{chat.title}</strong> and its messages from your account?</>}
      blockedReason={blocked ? 'Wait for the response to finish before deleting this chat.' : undefined}
      onConfirm={() => { if (onConfirm(chat.id)) onClose() }}
      onClose={onClose}
      focusFallback={focusChatNavigation}
    />
  )
}
