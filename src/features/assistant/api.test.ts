import { afterEach, expect, it, vi } from 'vitest'
import { buildMessages, sendMessage } from './api'
import type { ChatMessage, ChatTurn } from './types'

const messages: ChatMessage[] = [{ role: 'user', content: 'Hello' }]
function stream(frames: string) {
  const bytes = new TextEncoder().encode(frames)
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  }), { headers: { 'content-type': 'text/event-stream' } })))
}
afterEach(() => vi.unstubAllGlobals())

it('posts context with same-origin credentials and decodes split UTF-8 characters, frames, and heartbeats', async () => {
  stream(': heartbeat\n\nevent: message.delta\r\ndata: {"text":"你好"}\r\n\r\nevent: message.completed\ndata: {}\n\n')
  const onText = vi.fn()
  await sendMessage(messages, new AbortController().signal, onText)
  expect(onText).toHaveBeenCalledExactlyOnceWith('你好')
  expect(fetch).toHaveBeenCalledWith('/v1/chat', expect.objectContaining({
    method: 'POST', credentials: 'same-origin', body: JSON.stringify({ messages }),
  }))
})

it.each([
  ['', 'The connection ended before the response was complete.'],
  ['event: message.failed\ndata: {"message":"Try again later."}\n\n', 'Try again later.'],
])('preserves partial text on failure or early EOF', async (terminal, error) => {
  stream('event: message.delta\ndata: {"text":"Partial"}\n\n' + terminal)
  const onText = vi.fn()
  await expect(sendMessage(messages, new AbortController().signal, onText)).rejects.toThrow(error)
  expect(onText).toHaveBeenCalledExactlyOnceWith('Partial')
})

it('sends up to six complete turns and truncates history only at turn boundaries', () => {
  const turns: ChatTurn[] = Array.from({ length: 8 }, (_, index) => ({
    id: String(index), prompt: 'a'.repeat(10000), answer: `Answer ${index}`, startedAt: index, status: 'complete',
  }))
  turns[7].status = 'failed'
  const context = buildMessages(turns, 'Follow up')
  expect(context).toHaveLength(7)
  expect(context.at(-2)?.content).toBe('Answer 6')
  expect(context.at(-1)?.content).toBe('Follow up')
  expect(buildMessages(turns.map(turn => ({ ...turn, prompt: 'Earlier' })), 'Follow up')).toHaveLength(13)
})

it('delivers an operation-only batch after explicit completion and discards it on a truncated stream', async () => {
  const context = { version: 1 as const, items: [], references: [] }
  const onOperations = vi.fn()
  const options = { context, onOperations }
  const operations = [{ op: 'create_table', key: 't', name: '计划表', columns: [{ name: 'Date', type: 'date' }] }]
  const frame = 'event: resource.operations\ndata: ' + JSON.stringify({ operations }) + '\n\n'
  stream(frame)
  await expect(sendMessage(messages, new AbortController().signal, vi.fn(), options)).rejects.toThrow('before the response was complete')
  expect(onOperations).not.toHaveBeenCalled()
  stream(frame + 'event: message.completed\ndata: {}\n\n')
  await sendMessage(messages, new AbortController().signal, vi.fn(), options)
  expect(onOperations).toHaveBeenCalledExactlyOnceWith(operations)
})
