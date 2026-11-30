// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { sendMessage } from '../features/assistant/api'

vi.mock('../features/assistant/api', async importOriginal => ({
  ...await importOriginal<typeof import('../features/assistant/api')>(),
  sendMessage: vi.fn(),
}))

beforeEach(() => {
  localStorage.setItem('noodo:workspace-layout', '{"sidebarExpanded":true}')
  vi.mocked(sendMessage).mockReset()
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const select = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const input = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Task input' })
const write = (value: string) => fireEvent.change(input(), { target: { value } })

it('opens directly in Agent and preserves the draft when switching destinations', () => {
  render(<App />)
  expect(screen.getByRole('button', { name: 'Agent' }).getAttribute('aria-current')).toBe('page')
  write('A draft')
  select('Workspace')
  expect(screen.getByRole('heading', { name: 'Workspace', level: 1 })).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
  select('Agent')
  expect(input().value).toBe('A draft')
  expect(sendMessage).not.toHaveBeenCalled()
})

it('restores the desktop Resources panel on returning to Agent', () => {
  render(<App />)
  select('Open right panel')
  expect(screen.getByRole('complementary', { name: 'Resources' })).toBeTruthy()
  select('Workspace')
  expect(screen.queryByRole('complementary', { name: 'Resources' })).toBeNull()
  select('Agent')
  expect(screen.getByRole('button', { name: 'Close right panel' }).getAttribute('aria-expanded')).toBe('true')
  select('Close right panel')
  expect(screen.queryByRole('complementary', { name: 'Resources' })).toBeNull()
})

it('continues background streams and passes the completed turn as follow-up context', async () => {
  let finish!: () => void
  vi.mocked(sendMessage).mockImplementationOnce((_messages, _signal, onText) => new Promise<void>(resolve => {
    finish = () => {
      onText('First answer')
      resolve()
    }
  }))
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Second answer'))
  render(<App />)
  write('First prompt')
  select('Send task')
  select('Workspace')
  await act(async () => finish())
  select('Agent')
  expect(screen.getByText('First answer')).toBeTruthy()
  write('Follow up')
  select('Send task')
  expect(await screen.findByText('Second answer')).toBeTruthy()
  expect(sendMessage).toHaveBeenLastCalledWith([
    { role: 'user', content: 'First prompt' },
    { role: 'assistant', content: 'First answer' },
    { role: 'user', content: 'Follow up' },
  ], expect.any(AbortSignal), expect.any(Function))
})

it('stops a stream, keeps partial output visible, and retries the same prompt', async () => {
  vi.mocked(sendMessage).mockImplementationOnce((_messages, signal, onText) => {
    onText('Partial reply')
    return new Promise<void>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  })
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Full reply'))
  render(<App />)
  write('Question')
  select('Send task')
  select('Stop response')
  expect(await screen.findByText('Response stopped.')).toBeTruthy()
  expect(screen.getByText('Partial reply')).toBeTruthy()
  write('Unsent follow-up')
  select('Retry response')
  expect(await screen.findByText('Full reply')).toBeTruthy()
  expect(screen.queryByText('Partial reply')).toBeNull()
  expect(input().value).toBe('Unsent follow-up')
  expect(sendMessage).toHaveBeenLastCalledWith([
    { role: 'user', content: 'Question' },
  ], expect.any(AbortSignal), expect.any(Function))
})

it('shows a failed send and lets the user submit another message from the composer', async () => {
  vi.mocked(sendMessage).mockRejectedValueOnce(new Error('Connection lost'))
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Next reply'))
  render(<App />)
  write('First prompt')
  select('Send task')
  expect((await screen.findByRole('alert')).textContent).toBe('Connection lost')
  expect(screen.getByText('Connection lost', { selector: '[role="status"]' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Retry response' })).toBeNull()
  write('New prompt')
  select('Send task')
  expect(await screen.findByText('Next reply')).toBeTruthy()
  expect(sendMessage).toHaveBeenLastCalledWith([
    { role: 'user', content: 'New prompt' },
  ], expect.any(AbortSignal), expect.any(Function))
})
