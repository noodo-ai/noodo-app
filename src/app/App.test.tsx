// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import type { ReadableAccountData } from '../features/account/data'
import { sendMessage, SignInRequiredError } from '../features/assistant/api'

vi.mock('../features/assistant/api', async importOriginal => ({
  ...await importOriginal<typeof import('../features/assistant/api')>(),
  sendMessage: vi.fn(),
}))

const fetchAccount = vi.fn()
const fetchData = vi.fn()
const sessionResponse = (username: string | null) => Response.json({ user: username ? { username } : null })

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
  fetchAccount.mockReset().mockImplementation(async () => sessionResponse('ExistingUser'))
  fetchData.mockReset().mockImplementation(async (_url: string, options: RequestInit) => options.method === 'PUT'
    ? Response.json({ revision: JSON.parse(String(options.body)).revision + 1 })
    : Response.json({ revision: 0, data: null }))
  vi.stubGlobal('fetch', (url: string, options: RequestInit) => url === '/v1/account/data'
    ? fetchData(url, options) : fetchAccount(url, options))
  localStorage.setItem('noodo:workspace-layout', '{"sidebarExpanded":true}')
  vi.mocked(sendMessage).mockReset()
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const select = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const resourceOptions = { context: { version: 1, items: [], references: [] }, username: 'ExistingUser', onOperations: expect.any(Function) }
const input = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Task input' })
const write = (value: string) => fireEvent.change(input(), { target: { value } })
const renderApp = async () => { await act(async () => { render(<App />) }) }

it('opens directly in Agent and preserves the draft when switching destinations', async () => {
  await renderApp()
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
  await renderApp()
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
  await renderApp()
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
  await renderApp()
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

it('restores the desktop Resources panel on returning to Agent', async () => {
  await renderApp()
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
  await renderApp()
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
  await renderApp()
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
  await renderApp()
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
  await renderApp()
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
  await renderApp()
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
  await renderApp()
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

it('opens sign-in on Enter, keeps the draft, and sends it only after account creation', async () => {
  fetchAccount.mockImplementationOnce(async () => sessionResponse(null))
  await renderApp()
  write('Keep this draft')
  input().focus()
  fireEvent.keyDown(input(), { key: 'Enter' })

  const dialog = screen.getByRole('dialog', { name: 'Sign in' })
  expect(document.activeElement).toBe(within(dialog).getByLabelText('Username'))
  expect(input().value).toBe('Keep this draft')
  expect(sendMessage).not.toHaveBeenCalled()
  select('Create an account')
  fireEvent.change(within(dialog).getByLabelText('Username'), { target: { value: 'NewUser' } })
  fireEvent.change(within(dialog).getByLabelText('Password'), { target: { value: 'x' } })
  fetchAccount.mockImplementationOnce(async () => sessionResponse('NewUser'))
  select('Create an account')
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('Loading account data…')).toBeNull()
  })
  expect(fetchAccount).toHaveBeenLastCalledWith('/v1/auth/register', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ username: 'NewUser', password: 'x' }),
  }))
  expect(document.activeElement).toBe(input())
  expect(sendMessage).not.toHaveBeenCalled()
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Reply'))
  select('Send task')
  expect(await screen.findByText('Reply')).toBeTruthy()
})

it('shows English field errors before submitting incomplete account forms', async () => {
  fetchAccount.mockImplementationOnce(async () => sessionResponse(null))
  await renderApp()
  select('User')
  const dialog = within(screen.getByRole('dialog', { name: 'Sign in' }))
  const username = dialog.getByLabelText('Username')

  select('Sign in')
  expect(dialog.getByRole('alert').textContent).toBe('Enter your username.')
  expect(username.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(username)

  fireEvent.change(username, { target: { value: 'NewUser' } })
  select('Sign in')
  expect(dialog.getByRole('alert').textContent).toBe('Enter your password.')
  expect(document.activeElement).toBe(dialog.getByLabelText('Password'))

  select('Create an account')
  expect(dialog.queryByRole('alert')).toBeNull()
  select('Create an account')
  expect(dialog.getByRole('alert').textContent).toBe('Enter your password.')
  expect(fetchAccount).toHaveBeenCalledTimes(1)
})

it('opens the signed-in profile from User and returns to sign-in after logout', async () => {
  await renderApp()
  select('User')
  const dialog = screen.getByRole('dialog', { name: 'Account' })
  expect(within(dialog).getByText('ExistingUser')).toBeTruthy()
  fetchAccount.mockImplementationOnce(async () => new Response(null, { status: 204 }))
  select('Sign out')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(fetchAccount).toHaveBeenLastCalledWith('/v1/auth/logout', expect.objectContaining({
    method: 'POST', headers: { 'X-Noodo-Account': 'ExistingUser' },
  }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'User' }))
  select('User')
  expect(screen.getByRole('dialog', { name: 'Sign in' })).toBeTruthy()
})

it('can retry a message rejected by an expired session after signing in again', async () => {
  vi.mocked(sendMessage).mockRejectedValueOnce(new SignInRequiredError())
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Retried'))
  await renderApp()
  write('Retry this')
  select('Send task')
  const dialog = await screen.findByRole('dialog', { name: 'Sign in' })
  fireEvent.change(within(dialog).getByLabelText('Username'), { target: { value: 'ExistingUser' } })
  fireEvent.change(within(dialog).getByLabelText('Password'), { target: { value: 'long password' } })
  select('Sign in')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sendMessage).toHaveBeenCalledTimes(1)
  select('Retry response')
  expect(await screen.findByText('Retried')).toBeTruthy()
})

it('keeps migrated drafts and unsent CSVs in the browser until sending', async () => {
  const board = { items: {}, history: {}, inputs: [] }
  const draft = { input: 'New chat draft', board, references: [], pendingFiles: [] }
  let snapshot: ReadableAccountData = {
    version: 1, draft, saved: [],
    chats: [{
      ...draft, id: 'saved-chat', title: 'Saved chat', input: 'Saved follow-up',
      turns: [{ id: 'saved-turn', prompt: 'Old question', answer: 'Partial reply', startedAt: 10, status: 'responding' }],
    }],
  }
  let revision = 3
  fetchData.mockImplementation(async (_url: string, options: RequestInit) => {
    if (options.method !== 'PUT') return Response.json({ revision, data: snapshot })
    const body = JSON.parse(String(options.body))
    snapshot = body.data
    revision = body.revision + 1
    return Response.json({ revision })
  })
  await renderApp()
  expect(input().value).toBe('New chat draft')
  write('Local new chat draft')
  select('Saved chat')
  expect(screen.getByText('Partial reply')).toBeTruthy()
  expect(screen.getByText('Response stopped.')).toBeTruthy()
  expect(input().value).toBe('Saved follow-up')
  write('Updated follow-up')
  const bytes = new TextEncoder().encode('Column\nValue\n')
  const file = Object.assign(new File([bytes], 'local.csv', { type: 'text/csv' }), {
    arrayBuffer: async () => bytes.buffer,
  })
  fireEvent.drop(screen.getByRole('region', { name: 'Agent' }), {
    dataTransfer: { types: ['Files'], files: [file] },
  })
  await screen.findByRole('button', { name: 'Remove local.csv' })
  await act(async () => { fireEvent(window, new Event('pagehide')) })
  expect(fetchData.mock.calls.some(([, options]) => options.method === 'PUT')).toBe(false)
  expect(screen.queryByText('Saving changes…')).toBeNull()
  cleanup()
  await renderApp()
  expect(input().value).toBe('Local new chat draft')
  select('Saved chat')
  expect(input().value).toBe('Updated follow-up')
  await screen.findByRole('button', { name: 'Remove local.csv' })
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Sent reply'))
  select('Send task')
  await screen.findByText('Sent reply')
  await act(async () => { fireEvent(window, new Event('pagehide')) })
  await waitFor(() => {
    const put = fetchData.mock.calls.find(([, options]) => options.method === 'PUT')
    expect(put).toBeDefined()
    expect(put?.[1].headers['X-Noodo-Account']).toBe('ExistingUser')
    expect(JSON.parse(put?.[1].body)).toMatchObject({
      revision: 3, data: {
        chats: [{ turns: [{ prompt: 'Old question' }, { prompt: 'Updated follow-up' }],
          board: { items: expect.any(Object) },
        }],
      },
    })
    const { data: synced } = JSON.parse(put?.[1].body)
    expect(Object.keys(synced).sort()).toEqual(['chats', 'saved', 'version'])
    expect(Object.keys(synced.chats[0]).sort()).toEqual(['board', 'id', 'title', 'turns'])
    expect(Object.values(synced.chats[0].board.items)).toMatchObject([{ name: 'local.csv' }])
  })
  cleanup()
  await renderApp()
  expect(input().value).toBe('Local new chat draft')
  select('Saved chat')
  expect(input().value).toBe('')
  expect(await screen.findByText('Sent reply')).toBeTruthy()
})

it('replays an unconfirmed snapshot before saving newer edits', async () => {
  let firstBody: string | undefined
  fetchData.mockImplementation(async (_url: string, options: RequestInit) => {
    if (options.method !== 'PUT') return Response.json({ revision: 0, data: null })
    const body = String(options.body)
    const { revision } = JSON.parse(body)
    if (!firstBody) {
      firstBody = body
      throw new TypeError('Response lost after commit')
    }
    if (revision === 0 && body !== firstBody) return Response.json({}, { status: 409 })
    return Response.json({ revision: revision + 1 })
  })
  vi.mocked(sendMessage)
    .mockImplementationOnce(async (_messages, _signal, onText) => onText('First answer'))
    .mockImplementationOnce(async (_messages, _signal, onText) => onText('Second answer'))
  await renderApp()
  write('First message')
  select('Send task')
  await screen.findByText('First answer')
  await screen.findByText('Account data could not be saved.')
  write('Second message')
  select('Send task')
  await screen.findByText('Second answer')
  select('Retry saving')
  await waitFor(() => {
    const writes = fetchData.mock.calls.filter(([, options]) => options.method === 'PUT')
    expect(writes.map(([, options]) => JSON.parse(options.body).revision)).toEqual([0, 0, 1])
    expect(writes[1][1].body).toBe(firstBody)
    expect(JSON.parse(writes[2][1].body).data.chats[0].turns.map((turn: { prompt: string }) => turn.prompt))
      .toEqual(['First message', 'Second message'])
    expect(screen.queryByText('Saving changes…')).toBeNull()
  })
})

it('carries a guest Workspace save through sign-in and recovers from quota by removing it', async () => {
  fetchAccount.mockImplementationOnce(async () => sessionResponse(null))
  fetchData.mockImplementation(async (_url: string, options: RequestInit) => {
    if (options.method !== 'PUT') return Response.json({ revision: 0, data: null })
    const { revision, data } = JSON.parse(String(options.body))
    return data.saved.length ? Response.json({}, { status: 413 }) : Response.json({ revision: revision + 1 })
  })
  await renderApp()
  const bytes = new TextEncoder().encode('Column\nValue\n')
  const file = Object.assign(new File([bytes], 'guest.csv', { type: 'text/csv' }), {
    arrayBuffer: async () => bytes.buffer,
  })
  fireEvent.drop(screen.getByRole('region', { name: 'Agent' }), {
    dataTransfer: { types: ['Files'], files: [file] },
  })
  await screen.findByRole('button', { name: 'Remove guest.csv' })
  select('guest.csv')
  select('Save to workspace')
  expect(screen.getByRole('dialog', { name: 'Sign in' })).toBeTruthy()
  expect(screen.queryByText('Added guest.csv to Workspace.')).toBeNull()
  select('Close account dialog')
  select('Remove guest.csv')
  select('User')
  const dialog = screen.getByRole('dialog', { name: 'Sign in' })
  fireEvent.change(within(dialog).getByLabelText('Username'), { target: { value: 'ExistingUser' } })
  fireEvent.change(within(dialog).getByLabelText('Password'), { target: { value: 'password' } })
  select('Sign in')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  select('Workspace')
  expect(await screen.findByRole('heading', { name: 'guest.csv' })).toBeTruthy()
  expect(await screen.findByText('Account data exceeds the 32 MB storage limit.')).toBeTruthy()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  select('Remove guest.csv from Workspace')
  expect(screen.getByRole('heading', { name: 'guest.csv' })).toBeTruthy()
  select('Remove guest.csv from Workspace')
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('heading', { name: 'guest.csv' })).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Workspace', level: 1 }))
  select('Retry saving')
  await waitFor(() => {
    expect(screen.queryByText('Saving changes…')).toBeNull()
    const [, options] = fetchData.mock.calls.at(-1)!
    expect(JSON.parse(options.body).data.saved).toEqual([])
  })
})

it('reports a changed logout session and hides the previous account without clearing it', async () => {
  await renderApp()
  select('User')
  fetchAccount.mockImplementationOnce(async () => Response.json({
    error: { code: 'accountChanged', message: 'The browser session changed.' },
  }, { status: 409 }))
  select('Sign out')
  expect(await screen.findByText('The browser session changed.')).toBeTruthy()
  expect(screen.getByRole('dialog', { name: 'Sign in' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Agent' })).toBeNull()
})

it('recovers the sign-in dialog when an authentication request times out', async () => {
  fetchAccount.mockImplementationOnce(async () => sessionResponse(null))
  await renderApp()
  const deadline = new AbortController()
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal)
  fetchAccount.mockImplementationOnce((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
    options.signal?.addEventListener('abort', () => reject(options.signal?.reason), { once: true })
  }))
  select('User')
  const dialog = within(screen.getByRole('dialog', { name: 'Sign in' }))
  fireEvent.change(dialog.getByLabelText('Username'), { target: { value: 'ExistingUser' } })
  fireEvent.change(dialog.getByLabelText('Password'), { target: { value: 'password' } })
  select('Sign in')
  expect(timeout).toHaveBeenCalledWith(15000)
  expect(dialog.getByRole('button', { name: 'Close account dialog' }).hasAttribute('disabled')).toBe(true)
  deadline.abort()
  expect(await dialog.findByText('The account service is unavailable. Try again.')).toBeTruthy()
  expect(dialog.getByRole('button', { name: 'Close account dialog' }).hasAttribute('disabled')).toBe(false)
})

it('hides Resources during account recovery and does not reopen a previous account delete dialog', async () => {
  const draft = { input: '', board: { items: {}, history: {}, inputs: [] }, references: [], pendingFiles: [] }
  const snapshot = (title: string) => ({
    version: 1, draft, saved: [],
    chats: [{ ...draft, id: crypto.randomUUID(), title, turns: [] }],
  })
  fetchData.mockImplementation(async (_url: string, options: RequestInit) => {
    if (options.method === 'PUT') return Response.json({}, { status: 401 })
    const username = new Headers(options.headers).get('X-Noodo-Account')
    return Response.json({ revision: 1, data: snapshot(username === 'ExistingUser' ? 'First account title' : 'Second account title') })
  })
  vi.mocked(sendMessage).mockImplementationOnce(async (_messages, _signal, onText) => onText('Acknowledged'))
  await renderApp()
  select('Open right panel')
  const workspace = screen.getByRole('main')
  expect(workspace.classList.contains('right-panel-open')).toBe(true)
  write('Unsaved message')
  select('Send task')
  await screen.findByText('Acknowledged')
  write('Keep this private draft')
  select('Start a new chat')
  select('Delete chat: First account title')
  expect(screen.getByRole('dialog', { name: 'Delete chat?' })).toBeTruthy()
  const dialog = await screen.findByRole('dialog', { name: 'Sign in' })
  expect(workspace.classList.contains('right-panel-open')).toBe(false)
  expect(screen.queryByRole('button', { name: 'Open right panel' })).toBeNull()
  expect(screen.queryByRole('dialog', { name: 'Delete chat?' })).toBeNull()
  fireEvent.change(within(dialog).getByLabelText('Username'), { target: { value: 'OtherUser' } })
  fireEvent.change(within(dialog).getByLabelText('Password'), { target: { value: 'password' } })
  fetchAccount.mockImplementationOnce(async () => sessionResponse('OtherUser'))
  select('Sign in')
  await screen.findByRole('button', { name: 'Second account title' })
  expect(input().value).toBe('')
  expect(screen.queryByText('First account title')).toBeNull()
  expect(screen.queryByRole('dialog', { name: 'Delete chat?' })).toBeNull()
  expect(workspace.classList.contains('right-panel-open')).toBe(true)
})
