import type { ChatMessage, ChatTurn } from './types'

export function buildMessages(turns: ChatTurn[], prompt: string): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: 'user', content: prompt }]
  let length = prompt.length
  for (let index = turns.length - 1; index >= 0 && messages.length < 13; index--) {
    const turn = turns[index]
    if (turn.status !== 'complete') continue
    length += turn.prompt.length + turn.answer.length
    if (length > 40000 || turn.answer.length > 24000) break
    messages.unshift(
      { role: 'user', content: turn.prompt },
      { role: 'assistant', content: turn.answer },
    )
  }
  return messages
}

function hasMessage(value: unknown): value is { message: string } {
  return value !== null && typeof value === 'object' &&
    'message' in value && typeof value.message === 'string'
}

export async function sendMessage(
  messages: ChatMessage[],
  signal: AbortSignal,
  onText: (text: string) => void,
): Promise<void> {
  const response = await fetch('/v1/chat', {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ messages }),
    signal,
  })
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
        if (event === 'message.completed' && receivedText) return
        if (event === 'message.delta' || event === 'message.failed') {
          const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
          const payload: unknown = JSON.parse(data)
          if (event === 'message.failed') {
            throw new Error(hasMessage(payload) ? payload.message : 'The response could not be completed.')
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
