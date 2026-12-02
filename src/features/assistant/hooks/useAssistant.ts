import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { buildResourceContext } from '../../resources/context'
import { applyOperations, errorText } from '../../resources/operations'
import { getSource, MAX_CONTEXT_ITEMS, type Board, type CsvResource, type OperationResult, type SavedResource } from '../../resources/types'
import { attachSavedResource } from '../../resources/workspace'
import { buildMessages, sendMessage, SignInRequiredError } from '../api'
import { EMPTY_DRAFT, type AccountData } from '../../account/data'
import { MAX_PROMPT_LENGTH, type ChatDraft, type ChatTurn, type LocalChat } from '../types'

export function canRetry(turn: ChatTurn | undefined): turn is ChatTurn {
  return turn?.status === 'stopped' || (turn?.status === 'failed' && !!(turn.resourceFailure || turn.signInRequired))
}

export function useAssistant(
  { chats, draft }: AccountData,
  setData: Dispatch<SetStateAction<AccountData>>,
  username: string | undefined,
  onSignInRequired: () => void,
) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const setChats = (update: (chats: LocalChat[]) => LocalChat[]) =>
    setData(current => ({ ...current, chats: update(current.chats) }))
  const setDraft = (update: (draft: ChatDraft) => ChatDraft) =>
    setData(current => ({ ...current, draft: update(current.draft) }))
  const controllers = useRef(new Map<string, AbortController>())
  const selected = chats.find(({ id }) => id === selectedId)
  const current = selected ?? draft
  const last = selected?.turns.at(-1)

  useEffect(() => {
    const active = controllers.current
    return () => {
      for (const controller of active.values()) controller.abort()
      active.clear()
    }
  }, [])

  const updateChat = (id: string, update: (chat: LocalChat) => LocalChat) => {
    setChats(chats => chats.map(chat => chat.id === id ? update(chat) : chat))
  }

  const updateDraft = (update: (draft: ChatDraft) => ChatDraft) => {
    if (selected) updateChat(selected.id, chat => ({ ...chat, ...update(chat) }))
    else setDraft(update)
  }

  const execute = async (chat: LocalChat, prompt: string, retry: boolean, turnId = crypto.randomUUID()) => {
    if (controllers.current.has(chat.id)) return
    const controller = new AbortController()
    controllers.current.set(chat.id, controller)
    const history = retry ? chat.turns.slice(0, -1) : chat.turns
    const references = retry ? chat.turns.at(-1)?.referenceIds ?? [] : chat.references
    const turn: ChatTurn = {
      id: turnId, prompt, answer: '', status: 'responding', startedAt: Date.now(), referenceIds: references,
    }
    const next = {
      ...chat, localOnly: undefined, title: chat.turns.length ? chat.title : prompt.slice(0, 80),
      input: retry ? chat.input : '', references: retry ? chat.references : [], pendingFiles: retry ? chat.pendingFiles : [],
      turns: [...history, turn],
    }
    setChats(chats => [next, ...chats.filter(({ id }) => id !== chat.id)])
    const updateTurn = (update: (turn: ChatTurn) => ChatTurn) => {
      if (controllers.current.get(chat.id) !== controller) return
      updateChat(chat.id, current => ({
        ...current,
        turns: current.turns.map(item => item.id === turn.id ? update(item) : item),
      }))
    }
    let resourceFailure = references.length > 0
    try {
      const items = retry ? Object.fromEntries(Object.entries(chat.board.items).filter(([id]) => !chat.pendingFiles.includes(id))) : chat.board.items
      const context = buildResourceContext({ ...chat.board, items }, references)
      let result: OperationResult | undefined
      await sendMessage(buildMessages(history, prompt), controller.signal, text => {
        updateTurn(item => ({ ...item, answer: item.answer + text }))
      }, {
        context, username,
        onOperations: operations => {
          resourceFailure = true
          result = applyOperations(chat.board, operations, context.items.map(item => item.id))
        },
      })
      controller.signal.throwIfAborted()
      const output = result
      const completedAt = Date.now()
      if (output && controllers.current.get(chat.id) === controller) {
        updateChat(chat.id, current => {
          const stale = current.board.items !== chat.board.items
          const pending = output.impacts.length > 0
          const error = 'Resources changed while the Agent was responding. Retry to use the latest version.'
          return {
            ...current,
            board: stale || pending ? current.board : output.board,
            turns: current.turns.map(item => item.id !== turn.id ? item : {
              ...item, completedAt, status: stale ? 'failed' : 'complete',
              error: stale ? error : undefined, resourceFailure: stale,
              resources: !stale && !pending ? { created: output.created, changes: output.changes } : undefined,
              proposal: !stale && pending ? { basedOn: chat.board.items, result: output } : undefined,
              resourceStatus: !stale && !pending && !output.created.length && !output.changes.length
                ? 'Resources already match the requested settings.' : undefined,
            }),
          }
        })
      } else {
        updateTurn(item => ({ ...item, status: 'complete', completedAt }))
      }
    } catch (error) {
      const completedAt = Date.now()
      const stopped = controller.signal.aborted
      const signInRequired = !stopped && error instanceof SignInRequiredError
      if (signInRequired) onSignInRequired()
      updateTurn(item => ({
        ...item,
        signInRequired,
        status: stopped ? 'stopped' : 'failed',
        error: stopped ? undefined : errorText(error),
        resourceFailure: resourceFailure || (error instanceof Error && error.name === 'invalidResourceOperation'),
        completedAt,
      }))
    } finally {
      if (controllers.current.get(chat.id) === controller) controllers.current.delete(chat.id)
    }
  }

  const send = () => {
    const prompt = current.input.trim()
    if (!prompt || prompt.length > MAX_PROMPT_LENGTH) return
    const chat = selected ?? { ...draft, id: crypto.randomUUID(), title: prompt.slice(0, 80), turns: [] }
    if (controllers.current.has(chat.id)) return
    if (!selected) {
      setSelectedId(chat.id)
      setDraft(() => EMPTY_DRAFT)
    }
    const turnId = crypto.randomUUID()
    void execute(chat, prompt, false, turnId)
    return { conversationId: chat.id, turnId }
  }

  return {
    conversations: chats,
    respondingIds: chats.filter(chat => chat.turns.at(-1)?.status === 'responding').map(chat => chat.id),
    selectedId,
    turns: selected?.turns ?? [],
    input: current.input,
    board: current.board,
    references: current.references,
    last,
    busy: last?.status === 'responding',
    setInput: (input: string) => updateDraft(draft => ({ ...draft, input })),
    setBoard: (board: Board) => updateDraft(draft => {
      const bound = new Set(Object.values(board.items).map(resource => getSource(resource)?.id))
      return { ...draft, board, pendingFiles: draft.pendingFiles.filter(id => !bound.has(id)) }
    }),
    addFiles: (files: CsvResource[]) => {
      if (current.references.length + files.length > MAX_CONTEXT_ITEMS) throw new Error(`Reference up to ${MAX_CONTEXT_ITEMS} resources in one message.`)
      updateDraft(draft => ({
        ...draft,
        board: {
          ...draft.board,
          items: { ...draft.board.items, ...Object.fromEntries(files.map(file => [file.id, file])) },
          inputs: [...draft.board.inputs, ...files.map(file => file.id)],
        },
        references: [...draft.references, ...files.map(file => file.id)],
        pendingFiles: [...draft.pendingFiles, ...files.map(file => file.id)],
      }))
    },
    addReference: (id: string) => {
      if (current.references.includes(id)) return
      if (current.references.length >= MAX_CONTEXT_ITEMS) throw new Error(`Reference up to ${MAX_CONTEXT_ITEMS} resources in one message.`)
      updateDraft(draft => ({ ...draft, references: draft.references.includes(id) ? draft.references : [...draft.references, id] }))
    },
    removeReference: (id: string) => updateDraft(draft => {
      const references = draft.references.filter(item => item !== id)
      if (!draft.pendingFiles.includes(id) || Object.values(draft.board.items).some(resource => getSource(resource)?.id === id)) {
        return { ...draft, references }
      }
      const items = { ...draft.board.items }
      const history = { ...draft.board.history }
      delete items[id]
      delete history[id]
      return {
        ...draft, references, pendingFiles: draft.pendingFiles.filter(item => item !== id),
        board: { items, history, inputs: draft.board.inputs.filter(item => item !== id) },
      }
    }),
    addSavedResource: (entry: SavedResource) => {
      if (!draft.references.includes(entry.root)) {
        if (draft.references.length >= MAX_CONTEXT_ITEMS) throw new Error(`Reference up to ${MAX_CONTEXT_ITEMS} resources in one message.`)
        const board = attachSavedResource(draft.board, entry)
        setDraft(current => ({ ...current, board, references: [...current.references, entry.root] }))
      }
      setSelectedId(null)
    },
    decide: (turnId: string, apply: boolean) => {
      if (!selected) return
      updateChat(selected.id, chat => {
        const proposal = chat.turns.find(turn => turn.id === turnId)?.proposal
        if (!proposal) return chat
        const accepted = apply && chat.board.items === proposal.basedOn
        return {
          ...chat,
          board: accepted ? proposal.result.board : chat.board,
          turns: chat.turns.map(turn => turn.id !== turnId ? turn : {
            ...turn, proposal: undefined,
            resources: accepted ? { created: proposal.result.created, changes: proposal.result.changes } : undefined,
            resourceStatus: accepted ? 'Changes applied.' : apply
              ? 'Resources changed since this proposal. Ask again to use the latest version.' : 'Changes dismissed.',
          }),
        }
      })
    },
    newChat: () => setSelectedId(null),
    open: setSelectedId,
    deleteConversation: (id: string) => {
      if (controllers.current.has(id)) return false
      setChats(chats => chats.filter(chat => chat.id !== id))
      setSelectedId(current => current === id ? null : current)
      return true
    },
    send,
    retry: () => {
      if (selected && canRetry(last)) {
        void execute(selected, last.prompt, true)
      }
    },
    stopAll: () => {
      if (!controllers.current.size) return
      for (const controller of controllers.current.values()) controller.abort()
      controllers.current.clear()
      const completedAt = Date.now()
      setChats(chats => chats.map(chat => chat.turns.at(-1)?.status !== 'responding' ? chat : ({
        ...chat,
        turns: chat.turns.map(turn => turn.status === 'responding' ? { ...turn, status: 'stopped', completedAt } : turn),
      })))
    },
    resetSession: () => {
      for (const controller of controllers.current.values()) controller.abort()
      controllers.current.clear()
      setSelectedId(null)
    },
    cancel: () => {
      if (selected) controllers.current.get(selected.id)?.abort()
    },
  }
}
