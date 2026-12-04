import { IconButton } from '../../../shared/components/IconButton'
import { useState } from 'react'
import { DeleteChatDialog } from './DeleteChatDialog'
import { LoaderCircle, X } from 'lucide-react'
import type { Conversation } from '../../assistant/types'
export interface RecentChatsProps {
  chats: Conversation[]
  activeConversationId: string | null
  onDeleteChat: (id: string) => boolean
  respondingIds?: string[]
  onOpenChat: (id: string) => void
}
export function RecentChats({ chats, activeConversationId, onOpenChat, onDeleteChat, respondingIds = [] }: RecentChatsProps) {
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const deleteTarget = chats.find(chat => chat.id === deleteId)
  if (deleteId && !deleteTarget) setDeleteId(null)
  if (!chats.length) return null
  return (
    <section className="recent-chats" aria-labelledby="recent-chats-heading">
      <h2 id="recent-chats-heading">Recent</h2>
      {chats.map((chat) => (
        <div aria-busy={respondingIds.includes(chat.id)} className={`recent-chat-row ${chat.id === activeConversationId ? 'active' : ''} ${respondingIds.includes(chat.id) ? 'responding' : ''}`} key={chat.id}>
          <button
            className="recent-chat-open"
            type="button"
            aria-current={chat.id === activeConversationId ? 'page' : undefined}
            title={chat.title}
            onClick={() => onOpenChat(chat.id)}
          >
            <span className="recent-chat-label">{chat.title}</span>
          </button>
          {respondingIds.includes(chat.id) && (
            <span className="recent-chat-loading" role="status" aria-label={`Responding: ${chat.title}`}>
              <LoaderCircle size={14} strokeWidth={1.65} aria-hidden="true" />
            </span>
          )}
          <IconButton
            className="recent-chat-delete"
            type="button"
            label={`Delete chat: ${chat.title}`}
            tooltip={respondingIds.includes(chat.id) ? 'Wait for the response to finish' : 'Delete chat'}
            disabled={respondingIds.includes(chat.id)}
            onClick={() => setDeleteId(chat.id)}
          >
            <X size={14} strokeWidth={1.65} />
          </IconButton>
        </div>
      ))}
      {deleteTarget && (
        <DeleteChatDialog
          chat={deleteTarget}
          blocked={respondingIds.includes(deleteTarget.id)}
          onConfirm={onDeleteChat}
          onClose={() => setDeleteId(null)}
        />
      )}
    </section>
  )
}
