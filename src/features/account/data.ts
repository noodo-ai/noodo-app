import type { ChatDraft, ChatTurn, LocalChat } from '../assistant/types'
import { EMPTY_BOARD, type Board, type SavedResource } from '../resources/types'

export const EMPTY_DRAFT: ChatDraft = { input: '', board: EMPTY_BOARD, references: [], pendingFiles: [] }

export interface AccountData {
  chats: LocalChat[]
  draft: ChatDraft
  saved: SavedResource[]
}

export const EMPTY_ACCOUNT_DATA: AccountData = { chats: [], draft: EMPTY_DRAFT, saved: [] }

type StoredTurn = Omit<ChatTurn, 'proposal'> & { proposal?: { current: boolean; result: NonNullable<ChatTurn['proposal']>['result'] } }
type StoredChat = Pick<LocalChat, 'id' | 'title' | 'board'> & { turns: StoredTurn[] }
export interface StoredAccountData {
  version: 1
  chats: StoredChat[]
  saved: SavedResource[]
}

export interface ReadableAccountData extends Omit<StoredAccountData, 'chats'> {
  draft?: ChatDraft
  chats: (StoredChat & Partial<Pick<ChatDraft, 'input' | 'references' | 'pendingFiles'>>)[]
}

function selectBoardItems(board: Board, selected: (id: string) => boolean): Board {
  return {
    items: Object.fromEntries(Object.entries(board.items).filter(([id]) => selected(id))),
    inputs: board.inputs.filter(selected),
    history: Object.fromEntries(Object.entries(board.history).filter(([id]) => selected(id))),
  }
}

export function pendingBoard(chat: LocalChat): Board {
  if (!chat.pendingFiles.length) return EMPTY_BOARD
  const pending = new Set(chat.pendingFiles)
  return selectBoardItems(chat.board, id => pending.has(id))
}

export function withoutPendingFiles(board: Board, pendingFiles: string[]): Board {
  if (!pendingFiles.length) return board
  const pending = new Set(pendingFiles)
  return selectBoardItems(board, id => !pending.has(id))
}

export function sameEntries<T>(left: Record<string, T>, right: Record<string, T>): boolean {
  return left === right || (Object.keys(left).length === Object.keys(right).length &&
    Object.keys(left).every(key => Object.hasOwn(right, key) && left[key] === right[key]))
}

export function sameList<T>(left: T[], right: T[]): boolean {
  return left === right || (left.length === right.length && left.every((item, index) => item === right[index]))
}

export function sameBoard(left: Board, right: Board): boolean {
  return left === right || (sameEntries(left.items, right.items) && sameList(left.inputs, right.inputs) && sameEntries(left.history, right.history))
}

export function sameAccountChanges(left: AccountData, right: AccountData): boolean {
  if (left.saved !== right.saved) return false
  if (left.chats === right.chats) return true
  const leftChats = left.chats.filter(chat => !chat.localOnly)
  const rightChats = right.chats.filter(chat => !chat.localOnly)
  return leftChats.length === rightChats.length && leftChats.every((chat, index) => {
    const other = rightChats[index]
    return chat === other || (chat.id === other.id && chat.title === other.title && chat.turns === other.turns &&
      ((chat.board === other.board && sameList(chat.pendingFiles, other.pendingFiles)) ||
        sameBoard(withoutPendingFiles(chat.board, chat.pendingFiles), withoutPendingFiles(other.board, other.pendingFiles))))
  })
}

export function storeAccountData(snapshot: AccountData): StoredAccountData {
  return {
    saved: snapshot.saved, version: 1,
    chats: snapshot.chats.filter(chat => !chat.localOnly).map(chat => {
      const board = withoutPendingFiles(chat.board, chat.pendingFiles)
      return {
        id: chat.id, title: chat.title, board,
        turns: chat.turns.map(({ proposal, ...turn }) => {
          if (!proposal) return turn
          const created = new Set(proposal.result.created)
          const proposedBoard = selectBoardItems(proposal.result.board, id => Object.hasOwn(board.items, id) || created.has(id))
          return { ...turn, proposal: {
            current: proposal.basedOn === chat.board.items,
            result: { ...proposal.result, board: proposedBoard },
          } }
        }),
      }
    }),
  }
}

export function restoreAccountData(snapshot: ReadableAccountData | null): AccountData {
  if (!snapshot) return EMPTY_ACCOUNT_DATA
  const { chats, draft = EMPTY_DRAFT, saved } = snapshot
  return {
    draft, saved,
    chats: chats.map(chat => ({
      ...EMPTY_DRAFT,
      ...chat,
      turns: chat.turns.map(({ proposal, ...turn }) => ({
        ...turn,
        status: turn.status === 'responding' ? 'stopped' : turn.status,
        proposal: proposal && { basedOn: proposal.current ? chat.board.items : EMPTY_BOARD.items, result: proposal.result },
      })),
    })),
  }
}

export function hasDraft(draft: ChatDraft): boolean {
  return !!draft.input || draft.references.length > 0 || Object.keys(draft.board.items).length > 0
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
      localOnly: true,
    }, ...data.chats],
  }
}
