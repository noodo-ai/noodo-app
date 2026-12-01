// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
  vi.restoreAllMocks()
})

const select = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const resourceOptions = { context: { version: 1, items: [], references: [] }, onOperations: expect.any(Function) }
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

it('keeps the composer mounted while switching between New chat and a conversation', async () => {
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Ready'))
  render(<App />)
  const textarea = input()
  write('First prompt')
  textarea.focus()
  fireEvent.keyDown(textarea, { key: 'Enter' })
  await screen.findByText('Ready')
  expect(input()).toBe(textarea)
  expect(document.activeElement).toBe(textarea)

  write('Follow-up draft')
  select('Start a new chat')
  expect(input()).toBe(textarea)
  expect(textarea.value).toBe('')

  select('Add files and more')
  expect(screen.getByRole('listbox')).toBeTruthy()
  select('First prompt')
  expect(input()).toBe(textarea)
  expect(textarea.value).toBe('Follow-up draft')
  expect(screen.queryByRole('listbox')).toBeNull()
})

it('discards a pending file read when the shared composer switches drafts', async () => {
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Ready'))
  render(<App />)
  write('First conversation')
  select('Send task')
  await screen.findByText('Ready')
  select('Start a new chat')

  let finishRead!: (buffer: ArrayBuffer) => void
  const file = Object.assign(new File(['Column\nValue\n'], 'data.csv', { type: 'text/csv' }), {
    arrayBuffer: () => new Promise<ArrayBuffer>(resolve => { finishRead = resolve }),
  })
  fireEvent.drop(screen.getByRole('region', { name: 'Agent' }), {
    dataTransfer: { types: ['Files'], files: [file] },
  })
  expect(await screen.findByText('Reading files…')).toBeTruthy()

  select('First conversation')
  expect(screen.queryByText('Reading files…')).toBeNull()
  await act(async () => finishRead(new TextEncoder().encode('Column\nValue\n').buffer))
  expect(screen.queryByRole('button', { name: 'Remove data.csv' })).toBeNull()
  select('Start a new chat')
  expect(screen.queryByRole('button', { name: 'Remove data.csv' })).toBeNull()
})

it('attaches files dropped outside the composer and keeps drag feedback on the chat surface', async () => {
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Ready'))
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('CSV received'))
  render(<App />)
  const agent = screen.getByRole('region', { name: 'Agent' })
  const bytes = new TextEncoder().encode('Column\nValue\n')
  const file = Object.assign(new File([bytes], 'data.csv', { type: 'text/csv' }), {
    arrayBuffer: async () => bytes.buffer,
  })
  const dataTransfer = { types: ['Files'], dropEffect: 'none', files: [file] }
  fireEvent.dragEnter(agent, { dataTransfer })
  expect(within(agent).getByText('Drop files to attach').parentElement).toBe(agent)
  fireEvent.dragEnter(input(), { dataTransfer })
  fireEvent.dragLeave(agent, { dataTransfer })
  expect(within(agent).getByText('Drop files to attach')).toBeTruthy()
  fireEvent.dragLeave(input(), { dataTransfer })
  expect(within(agent).queryByText('Drop files to attach')).toBeNull()

  write('Question')
  select('Send task')
  await screen.findByText('Ready')
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add files and more' }).disabled).toBe(false))
  const messages = screen.getByRole('region', { name: 'Conversation messages' })
  fireEvent.dragOver(messages, { dataTransfer })
  expect(within(agent).getByText('Drop files to attach').parentElement).toBe(agent)
  fireEvent.drop(messages, { dataTransfer })
  expect(within(agent).queryByText('Drop files to attach')).toBeNull()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Remove data.csv' })).toBeTruthy())
  expect(input().value).toBe('')
  expect(document.activeElement).toBe(input())

  write('Summarize this CSV')
  select('Send task')
  await screen.findByText('CSV received')
  const references = within(messages).getByRole('group', { name: 'Referenced resources' })
  const prompt = within(messages).getByText('Summarize this CSV')
  expect(references.nextElementSibling).toBe(prompt)
  expect(within(references).queryByRole('button', { name: 'Remove data.csv' })).toBeNull()
  fireEvent.click(within(references).getByRole('button', { name: 'data.csv' }))
  expect(within(screen.getByRole('complementary', { name: 'Resources' })).getByRole('heading', { name: 'data.csv' })).toBeTruthy()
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
  ], expect.any(AbortSignal), expect.any(Function), resourceOptions)
})

it('stops a stream, keeps partial output visible, and retries the same prompt', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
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
  const messages = screen.getByRole('region', { name: 'Conversation messages' })
  messages.focus()
  fireEvent.keyDown(messages, { key: 'U' })
  expect(document.activeElement).toBe(input())
  expect(input().value).toBe('U')
  write('Unsent follow-up')
  fireEvent.keyDown(input(), { key: 'Enter' })
  expect(sendMessage).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('button', { name: 'Send task' })).toBeNull()
  expect(select('Stop response')).toBe(false)
  expect(await screen.findByText('Response stopped.')).toBeTruthy()
  expect(screen.getByText('Partial reply')).toBeTruthy()
  expect(sendMessage).toHaveBeenCalledTimes(1)
  expect(input().value).toBe('Unsent follow-up')
  select('Retry response')
  expect(await screen.findByText('Full reply')).toBeTruthy()
  expect(screen.queryByText('Partial reply')).toBeNull()
  expect(input().value).toBe('Unsent follow-up')
  expect(sendMessage).toHaveBeenLastCalledWith([
    { role: 'user', content: 'Question' },
  ], expect.any(AbortSignal), expect.any(Function), resourceOptions)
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
  ], expect.any(AbortSignal), expect.any(Function), resourceOptions)
})

it('delivers a resource to its original chat when another conversation finishes first', async () => {
  let settle!: () => void
  vi.mocked(sendMessage).mockImplementationOnce((_messages, _signal, _onText, tool) => new Promise<void>(resolve => {
    settle = () => {
      tool?.onOperations([{ op: 'create_table', key: 'first', name: 'Shared name', columns: [{ name: 'First', type: 'text' }] }])
      resolve()
    }
  }))
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, _onText, tool) => {
    tool?.onOperations([{ op: 'create_table', key: 'second', name: 'Shared name', columns: [{ name: 'Second', type: 'text' }] }])
  })
  render(<App />)
  write('First thread')
  select('Send task')
  select('Start a new chat')
  write('Second thread')
  select('Send task')
  await screen.findByRole('article', { name: 'Shared name' })
  write('Unsent')
  await act(async () => settle())
  expect(screen.getAllByRole('article', { name: 'Shared name' })).toHaveLength(1)
  select('Preview')
  const panel = screen.getByRole('complementary', { name: 'Resources' })
  const secondPanelContent = panel.firstElementChild
  expect(panel.textContent).toContain('Second')
  expect(panel.textContent).not.toContain('First')
  select('First thread')
  expect(screen.getByRole('complementary', { name: 'Resources' })).toBe(panel)
  expect(panel.firstElementChild).not.toBe(secondPanelContent)
  expect(input().value).toBe('')
  select('Preview')
  expect(panel.textContent).toContain('First')
  expect(panel.textContent).not.toContain('Second')
  select('Second thread')
  expect(input().value).toBe('Unsent')
  expect(panel.textContent).toContain('Second')
})

it('adds a saved table to the existing New chat draft and creates a conversation only when sent', async () => {
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, _onText, tool) => {
    tool?.onOperations([{ op: 'create_table', key: 't', name: 'Costs', columns: [{ name: 'Amount', type: 'number' }] }])
  })
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Table received'))
  render(<App />)
  write('Create Costs')
  select('Send task')
  await screen.findByRole('article', { name: 'Costs' })
  select('Save to workspace')
  select('Start a new chat')
  write('Compare my CSV with Costs')
  const bytes = new TextEncoder().encode('Amount\n12\n')
  const file = Object.assign(new File([bytes], 'actual.csv', { type: 'text/csv' }), {
    arrayBuffer: async () => bytes.buffer,
  })
  fireEvent.drop(screen.getByRole('region', { name: 'Agent' }), {
    dataTransfer: { types: ['Files'], files: [file] },
  })
  await screen.findByRole('button', { name: 'Remove actual.csv' })
  select('Workspace')
  select('Use in Agent')
  select('Workspace')
  select('Use in Agent')

  expect(screen.queryByRole('region', { name: 'Conversation messages' })).toBeNull()
  expect(screen.getByRole('button', { name: 'New chat' }).getAttribute('aria-current')).toBe('page')
  expect(within(screen.getByRole('region', { name: 'Recent' })).getAllByRole('button', { name: /^Delete chat:/ })).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Remove Costs' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Remove actual.csv' })).toBeTruthy()
  expect(input().value).toBe('Compare my CSV with Costs')
  expect(document.activeElement).toBe(input())
  expect(sendMessage).toHaveBeenCalledTimes(1)

  select('Send task')
  expect(await screen.findByText('Table received')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Compare my CSV with Costs' })).toBeTruthy()
  const context = vi.mocked(sendMessage).mock.lastCall?.[3]?.context
  expect(context?.items.map(item => item.name)).toEqual(['actual.csv', 'Costs'])
  expect(context?.references).toEqual(context?.items.map(item => item.id))
})

it('stages a destructive operation until the user applies it', async () => {
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, _onText, tool) => {
    tool?.onOperations([{ op: 'create_table', key: 't', name: 'Costs', columns: [
      { name: 'Item', type: 'text' }, { name: 'Amount', type: 'number' },
    ] }])
  })
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, _onText, tool) => {
    const target = tool?.context.references[0]
    if (target) tool?.onOperations([{ op: 'edit_table', target, dropColumns: ['Amount'] }])
  })
  render(<App />)
  write('Create Costs')
  select('Send task')
  await screen.findByRole('article', { name: 'Costs' })
  select('Use in chat')
  write('Drop Amount')
  select('Send task')
  expect(await screen.findByText('Costs: Remove Amount from 0 rows.')).toBeTruthy()
  expect(within(screen.getByRole('article', { name: 'Costs' })).getByText('Table · 0 rows · 2 columns')).toBeTruthy()
  select('Apply changes')
  expect(within(screen.getByRole('article', { name: 'Costs' })).getByText('Table · 0 rows · 1 column')).toBeTruthy()
  expect(screen.getAllByRole('article')).toHaveLength(1)
})
