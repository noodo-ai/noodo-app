import type { ChatDraft, ChatTurn, LocalChat } from '../assistant/types'
import { EMPTY_BOARD, type SavedResource } from '../resources/types'

export const EMPTY_DRAFT: ChatDraft = { input: '', board: EMPTY_BOARD, references: [], pendingFiles: [] }

export interface AccountData {
  chats: LocalChat[]
  draft: ChatDraft
  saved: SavedResource[]
}

export const EMPTY_ACCOUNT_DATA: AccountData = { chats: [], draft: EMPTY_DRAFT, saved: [] }

type StoredTurn = Omit<ChatTurn, 'proposal'> & { proposal?: { current: boolean; result: NonNullable<ChatTurn['proposal']>['result'] } }
export interface StoredAccountData extends Omit<AccountData, 'chats'> {
  version: 1
  chats: (Omit<LocalChat, 'turns'> & { turns: StoredTurn[] })[]
}

export function storeAccountData(snapshot: AccountData): StoredAccountData {
  return {
    ...snapshot, version: 1,
    chats: snapshot.chats.map(chat => ({
      ...chat,
      turns: chat.turns.map(({ proposal, ...turn }) => ({
        ...turn,
        proposal: proposal && { current: proposal.basedOn === chat.board.items, result: proposal.result },
      })),
    })),
  }
}

export function restoreAccountData(snapshot: StoredAccountData | null): AccountData {
  if (!snapshot) return EMPTY_ACCOUNT_DATA
  const { chats, draft, saved } = snapshot
  return {
    draft, saved,
    chats: chats.map(chat => ({
      ...chat,
      turns: chat.turns.map(({ proposal, ...turn }) => ({
        ...turn,
        status: turn.status === 'responding' ? 'stopped' : turn.status,
        proposal: proposal && { basedOn: proposal.current ? chat.board.items : EMPTY_BOARD.items, result: proposal.result },
      })),
    })),
  }
}

function hasDraft(draft: ChatDraft): boolean {
  return !!draft.input || Object.keys(draft.board.items).length > 0
}

export function includeGuestData(data: AccountData, guest: AccountData, previousDraftId: string): AccountData {
  const { draft, saved } = guest
  if (saved.length) {
    const guestRoots = new Set(saved.map(entry => entry.root))
    data = { ...data, saved: [...saved, ...data.saved.filter(entry => !guestRoots.has(entry.root))] }
  }
  if (!hasDraft(draft)) return data
  if (!hasDraft(data.draft)) return { ...data, draft }
  return {
    ...data,
    draft,
    chats: [{
      ...data.draft,
      id: previousDraftId,
      title: data.draft.input.trim().slice(0, 80) || 'Untitled draft',
      turns: [],
    }, ...data.chats],
  }
}
