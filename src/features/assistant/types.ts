export interface Conversation {
  id: string
  title: string
}

export interface ChatTurn {
  id: string
  prompt: string
  answer: string
  startedAt: number
  completedAt?: number
  status: 'responding' | 'complete' | 'stopped' | 'failed'
  error?: string
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export const MAX_PROMPT_LENGTH = 24000
