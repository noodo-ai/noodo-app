import type { Operation, ResourceContext } from '../resources/types'
import type { ChatMessage, ChatTurn } from './types'

export function buildMessages(turns: ChatTurn[], prompt: string): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: 'user', content: prompt }]
  let length = prompt.length
  for (let index = turns.length - 1; index >= 0 && messages.length < 13; index--) {
    const turn = turns[index]
    if (turn.status !== 'complete') continue
    const summary = turn.resources?.changes.map(change => change.description).join('. ') ||
      (turn.resources?.created.length ? 'Resources created.' : turn.resourceStatus)
    const answer = [turn.answer.trim() ? turn.answer : undefined, summary].filter(Boolean).join('\n\n') ||
      (turn.proposal ? 'Resource changes are awaiting approval.' : '')
    if (!answer) continue
    length += turn.prompt.length + answer.length
    if (length > 40000 || answer.length > 24000) break
    messages.unshift(
      { role: 'user', content: turn.prompt },
      { role: 'assistant', content: answer },
    )
  }
  return messages
}

function hasMessage(value: unknown): value is { message: string } {
  return value !== null && typeof value === 'object' &&
    'message' in value && typeof value.message === 'string'
}

export class SignInRequiredError extends Error {
  constructor() {
    super('Sign in to retry this message.')
  }
}

export async function sendMessage(
  messages: ChatMessage[],
  signal: AbortSignal,
  onText: (text: string) => void,
  resources?: { username?: string; context: ResourceContext; onOperations: (operations: Operation[]) => void },
): Promise<void> {
  const response = await fetch('/v1/chat', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json', Accept: 'text/event-stream',
      ...(resources?.username && { 'X-Noodo-Account': resources.username }),
    },
    body: JSON.stringify({ messages, resourceContext: resources?.context }),
    signal,
  })
  if (response.status === 401) throw new SignInRequiredError()
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: unknown } | null
    throw new Error(hasMessage(body?.error) ? body.error.message : 'The chat service could not process the request.')
  }
  if (!response.body || !response.headers.get('Content-Type')?.includes('text/event-stream')) {
    throw new Error('The chat service did not return a response stream.')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let receivedText = false
  let operations: Operation[] | undefined
  try {
    while (true) {
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      for (let boundary = /\r?\n\r?\n/.exec(buffer); boundary; boundary = /\r?\n\r?\n/.exec(buffer)) {
        const block = buffer.slice(0, boundary.index)
        buffer = buffer.slice(boundary.index + boundary[0].length)
        const lines = block.split(/\r?\n/)
        const event = lines.find((line) => line.startsWith('event:'))?.slice(6).trim()
        if (event === 'message.completed' && (receivedText || operations)) {
          if (operations) resources?.onOperations(operations)
          return
        }
        if (event === 'message.delta' || event === 'message.failed' || event === 'resource.operations') {
          const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
          const payload: unknown = JSON.parse(data)
          if (event === 'message.failed') {
            const error = new Error(hasMessage(payload) ? payload.message : 'The response could not be completed.')
            if (payload && typeof payload === 'object' && 'code' in payload && typeof payload.code === 'string') error.name = payload.code
            throw error
          }
          if (event === 'resource.operations') {
            if (!resources) continue
            if (operations || !payload || typeof payload !== 'object' || !('operations' in payload) ||
              !Array.isArray(payload.operations) || !payload.operations.length || payload.operations.length > 8 ||
              payload.operations.some(operation => !operation || typeof operation !== 'object' || typeof operation.op !== 'string')) {
              throw new Error('The chat service returned invalid resource operations.')
            }
            operations = payload.operations
            continue
          }
          if (payload && typeof payload === 'object' && 'text' in payload && typeof payload.text === 'string') {
            receivedText ||= payload.text.trim().length > 0
            onText(payload.text)
          } else {
            throw new Error('The chat service returned an invalid response.')
          }
        }
      }
    }
    throw new Error('The connection ended before the response was complete.')
  } finally {
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
