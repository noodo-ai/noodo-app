import type { ChatDraft, LocalChat } from '../assistant/types'
import { EMPTY_BOARD, type Board } from '../resources/types'
import { EMPTY_DRAFT, pendingBoard, sameBoard, sameEntries, sameList, withoutPendingFiles, type AccountData } from './data'

const databaseName = 'noodo-drafts'
const storeName = 'drafts'
const storagePrefix = 'noodo:drafts:'
const newChatKey = ''

type DraftFields = Omit<ChatDraft, 'board'> & { title?: string }
export interface BrowserDrafts {
  fields: Record<string, DraftFields>
  boards: Record<string, Board>
}

const scopeKey = (username?: string) => username ? `account:${username.toLowerCase()}` : 'guest'
const fieldsKey = (scope: string) => `${scope}:fields`
const boardsKey = (scope: string) => `${scope}:boards`
let database: Promise<IDBDatabase | undefined> | undefined

function openDatabase(): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined)
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch(() => {
    database = undefined
    return undefined
  })
}

function readStored(key: string): unknown {
  const raw = localStorage.getItem(storagePrefix + key)
  return raw === null ? undefined : JSON.parse(raw)
}

export async function loadBrowserDrafts(username?: string): Promise<BrowserDrafts | undefined> {
  const scope = scopeKey(username)
  try {
    const db = await openDatabase()
    if (!db) {
      const fields = readStored(fieldsKey(scope)) as BrowserDrafts['fields'] | undefined
      return fields && { fields, boards: (readStored(boardsKey(scope)) ?? {}) as BrowserDrafts['boards'] }
    }
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName)
      const store = transaction.objectStore(storeName)
      const fields = store.get(fieldsKey(scope))
      const boards = store.get(boardsKey(scope))
      transaction.oncomplete = () => resolve(fields.result && { fields: fields.result, boards: boards.result ?? {} })
      transaction.onabort = () => reject(transaction.error)
    })
  } catch {
    return undefined
  }
}

export function collectBrowserDrafts(data: AccountData, previous?: BrowserDrafts): BrowserDrafts {
  const fields: BrowserDrafts['fields'] = {}
  const boards: BrowserDrafts['boards'] = {}
  const collect = (id: string, draft: ChatDraft, board: Board, title?: string) => {
    const existing = previous?.fields[id]
    fields[id] = existing && existing.input === draft.input && existing.title === title &&
      sameList(existing.references, draft.references) && sameList(existing.pendingFiles, draft.pendingFiles)
      ? existing : { input: draft.input, references: draft.references, pendingFiles: draft.pendingFiles, title }
    if (!Object.keys(board.items).length) return
    const oldBoard = previous?.boards[id]
    boards[id] = oldBoard && sameBoard(oldBoard, board) ? oldBoard : board
  }
  collect(newChatKey, data.draft, data.draft.board)
  for (const chat of data.chats) {
    collect(chat.id, chat, chat.localOnly ? chat.board : pendingBoard(chat), chat.localOnly ? chat.title : undefined)
  }
  return {
    fields: previous && sameEntries(previous.fields, fields) ? previous.fields : fields,
    boards: previous && sameEntries(previous.boards, boards) ? previous.boards : boards,
  }
}

function draftPatch<T>(key: string, next: Record<string, T>, previous: Record<string, T> = {}) {
  const updates = Object.entries(next).filter(([id, value]) => !Object.hasOwn(previous, id) || previous[id] !== value)
  const removals = Object.keys(previous).filter(id => !Object.hasOwn(next, id))
  return { key, updates, removals }
}

export async function saveBrowserDrafts(username: string | undefined, drafts: BrowserDrafts, previous?: BrowserDrafts, clearGuest = false): Promise<void> {
  const scope = scopeKey(username)
  const patches = [
    draftPatch(fieldsKey(scope), drafts.fields, previous?.fields),
    draftPatch(boardsKey(scope), drafts.boards, previous?.boards),
  ].filter(({ updates, removals }) => updates.length || removals.length)
  const deletes = clearGuest && username ? [fieldsKey(scopeKey()), boardsKey(scopeKey())] : []
  if (!patches.length && !deletes.length) return
  const apply = (stored: unknown, patch: typeof patches[number]) => {
    const merged = { ...(stored as Record<string, unknown> | undefined), ...Object.fromEntries<unknown>(patch.updates) }
    for (const id of patch.removals) delete merged[id]
    return merged
  }
  const db = await openDatabase()
  if (!db) {
    for (const patch of patches) localStorage.setItem(storagePrefix + patch.key, JSON.stringify(apply(readStored(patch.key), patch)))
    for (const key of deletes) localStorage.removeItem(storagePrefix + key)
    return
  }
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite')
    const store = transaction.objectStore(storeName)
    for (const patch of patches) {
      const stored = store.get(patch.key)
      stored.onsuccess = () => { store.put(apply(stored.result, patch), patch.key) }
    }
    for (const key of deletes) store.delete(key)
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
  })
}

function combineBoards(board: Board, local: Board): Board {
  if (!Object.keys(local.items).length) return board
  return {
    items: { ...local.items, ...board.items },
    history: { ...local.history, ...board.history },
    inputs: [...new Set([...board.inputs, ...local.inputs])],
  }
}

export function restoreBrowserDrafts(data: AccountData, local: BrowserDrafts | undefined): AccountData {
  if (!local) return data
  const read = (id: string, board: Board): ChatDraft => {
    const { input, references, pendingFiles } = local.fields[id]
    return {
      input, references, board: combineBoards(board, local.boards[id] ?? EMPTY_BOARD),
      pendingFiles: pendingFiles.filter(file => !Object.hasOwn(board.items, file)),
    }
  }
  const chats = data.chats.map(chat => {
    if (!Object.hasOwn(local.fields, chat.id)) return chat
    const draft = read(chat.id, withoutPendingFiles(chat.board, chat.pendingFiles))
    const turns = draft.board === chat.board || !chat.turns.some(turn => turn.proposal?.basedOn === chat.board.items)
      ? chat.turns : chat.turns.map(turn => {
        if (turn.proposal?.basedOn !== chat.board.items) return turn
        const result = { ...turn.proposal.result, board: combineBoards(turn.proposal.result.board, local.boards[chat.id] ?? EMPTY_BOARD) }
        return { ...turn, proposal: { basedOn: draft.board.items, result } }
      })
    return { ...chat, ...draft, turns }
  })
  const syncedIds = new Set(chats.map(chat => chat.id))
  for (const [id, { title }] of Object.entries(local.fields)) {
    if (title !== undefined && !syncedIds.has(id)) {
      const chat: LocalChat = { ...read(id, EMPTY_BOARD), id, title, turns: [], localOnly: true }
      chats.push(chat)
    }
  }
  return { ...data, draft: Object.hasOwn(local.fields, newChatKey) ? read(newChatKey, EMPTY_DRAFT.board) : data.draft, chats }
}
