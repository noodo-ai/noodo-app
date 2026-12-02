import type { Board, OperationResult } from '../resources/types'

export interface Conversation {
  id: string
  title: string
}

export interface ChatDraft {
  input: string
  board: Board
  references: string[]
  pendingFiles: string[]
}

export interface LocalChat extends Conversation, ChatDraft {
  turns: ChatTurn[]
  localOnly?: true
}

export interface ChatTurn {
  id: string
  prompt: string
  answer: string
  startedAt: number
  completedAt?: number
  status: 'responding' | 'complete' | 'stopped' | 'failed'
  error?: string
  referenceIds?: string[]
  resources?: Pick<OperationResult, 'created' | 'changes'>
  proposal?: { basedOn: Board['items']; result: OperationResult }
  resourceStatus?: string
  resourceFailure?: boolean
  signInRequired?: boolean
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export const MAX_PROMPT_LENGTH = 24000
