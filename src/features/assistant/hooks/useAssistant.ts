import { useEffect, useRef, useState } from 'react'
import { buildMessages, sendMessage } from '../api'
import { MAX_PROMPT_LENGTH, type ChatTurn, type Conversation } from '../types'

interface LocalChat extends Conversation {
  input: string
  turns: ChatTurn[]
}

export function useAssistant() {
  const [chats, setChats] = useState<LocalChat[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const controllers = useRef(new Map<string, AbortController>())
  const selected = chats.find(({ id }) => id === selectedId)
  const input = selected?.input ?? draft
  const last = selected?.turns.at(-1)

  useEffect(() => {
    const active = controllers.current
    return () => {
      for (const controller of active.values()) controller.abort()
      active.clear()
    }
  }, [])

  const updateChat = (id: string, update: (chat: LocalChat) => LocalChat) => {
    setChats(current => current.map(chat => chat.id === id ? update(chat) : chat))
  }

  const execute = async (chat: LocalChat, prompt: string, retry: boolean) => {
    if (controllers.current.has(chat.id)) return
    const controller = new AbortController()
    controllers.current.set(chat.id, controller)
    const history = retry ? chat.turns.slice(0, -1) : chat.turns
    const turn: ChatTurn = {
      id: crypto.randomUUID(), prompt, answer: '', status: 'responding', startedAt: Date.now(),
    }
    const next = { ...chat, input: retry ? chat.input : '', turns: [...history, turn] }
    setChats(current => [next, ...current.filter(({ id }) => id !== chat.id)])
    const updateTurn = (update: (turn: ChatTurn) => ChatTurn) => {
      if (controllers.current.get(chat.id) !== controller) return
      updateChat(chat.id, current => ({
        ...current,
        turns: current.turns.map(item => item.id === turn.id ? update(item) : item),
      }))
    }
    try {
      await sendMessage(buildMessages(history, prompt), controller.signal, text => {
        updateTurn(item => ({ ...item, answer: item.answer + text }))
      })
      updateTurn(item => ({ ...item, status: 'complete', completedAt: Date.now() }))
    } catch (error) {
      updateTurn(item => ({
        ...item,
        status: controller.signal.aborted ? 'stopped' : 'failed',
        error: controller.signal.aborted ? undefined : error instanceof Error ? error.message : 'The response could not be completed.',
        completedAt: Date.now(),
      }))
    } finally {
      if (controllers.current.get(chat.id) === controller) controllers.current.delete(chat.id)
    }
  }

  const send = () => {
    const prompt = input.trim()
    if (!prompt || prompt.length > MAX_PROMPT_LENGTH) return
    const chat = selected ?? { id: crypto.randomUUID(), title: prompt.slice(0, 80), input: '', turns: [] }
    if (!selected) {
      setSelectedId(chat.id)
      setDraft('')
    }
    void execute(chat, prompt, false)
  }
  const respondingIds = chats.filter(chat => chat.turns.at(-1)?.status === 'responding').map(chat => chat.id)
  return {
    conversations: chats,
    respondingIds,
    selectedId,
    turns: selected?.turns ?? [],
    input,
    last,
    busy: last?.status === 'responding',
    setInput: (value: string) => selected
      ? updateChat(selected.id, chat => ({ ...chat, input: value }))
      : setDraft(value),
    newChat: () => setSelectedId(null),
    open: setSelectedId,
    deleteConversation: (id: string) => {
      if (controllers.current.has(id)) return false
      setChats(current => current.filter(chat => chat.id !== id))
      setSelectedId(current => current === id ? null : current)
      return true
    },
    send,
    retry: () => {
      if (selected && last?.status === 'stopped') {
        void execute(selected, last.prompt, true)
      }
    },
    cancel: () => {
      if (selected) controllers.current.get(selected.id)?.abort()
    },
  }
}
