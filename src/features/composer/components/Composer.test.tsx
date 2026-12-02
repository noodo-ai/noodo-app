// @vitest-environment jsdom
import { useRef, useState } from 'react'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { HomeHero } from './HomeHero'
import { examples } from '../data'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Composer, type ComposerProps } from './Composer'

beforeEach(() => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const props = () => ({
  value: 'Analyze this',
  onChange: vi.fn(),
  onSubmit: vi.fn(),
})
it('submits long questions within the chat request limit', () => {
  const callbacks = { ...props(), value: 'x'.repeat(8000) }
  render(<Composer {...callbacks} />)
  expect(screen.getByRole('textbox').getAttribute('maxlength')).toBe('24000')
  fireEvent.click(screen.getByRole('button', { name: 'Send task' }))
  expect(callbacks.onSubmit).toHaveBeenCalledOnce()
})


function ControlledComposer() {
  const [value, setValue] = useState('Draft: ')
  return <><button type="button">Other control</button><input aria-label="Search" /><Composer {...props()} value={value} onChange={setValue} /></>
}

it('redirects unfocused typing to the composer without losing the first character or cursor position', () => {
  render(<ControlledComposer />)
  const input = screen.getByRole('textbox', { name: 'Task input' }) as HTMLTextAreaElement
  fireEvent.keyDown(window, { key: 'a' })
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('Draft: a')
  expect(input.selectionStart).toBe(input.value.length)
  fireEvent.change(input, { target: { value: 'Edited' } })
  input.blur()
  fireEvent.keyDown(window, { key: '!' })
  expect(input.value).toBe('Edited!')
  expect(input.selectionStart).toBe(input.value.length)
})

it('does not steal input from another control, another tab, or a browser shortcut', () => {
  render(<ControlledComposer />)
  const input = screen.getByRole('textbox', { name: 'Task input' }) as HTMLTextAreaElement
  const search = screen.getByRole('textbox', { name: 'Search' })
  search.focus()
  fireEvent.keyDown(search, { key: 'a' })
  expect(document.activeElement).toBe(search)
  screen.getByRole('button', { name: 'Other control' }).focus()
  fireEvent.keyDown(window, { key: 'a' })
  expect(document.activeElement).not.toBe(input)
  ;(document.activeElement as HTMLElement).blur()
  fireEvent.keyDown(window, { key: 'r', ctrlKey: true })
  vi.mocked(document.hasFocus).mockReturnValue(false)
  fireEvent.keyDown(window, { key: 'a' })
  expect(input.value).toBe('Draft: ')
})

it('focuses before IME composition without inserting a synthetic Process key', () => {
  render(<ControlledComposer />)
  const input = screen.getByRole('textbox', { name: 'Task input' }) as HTMLTextAreaElement
  fireEvent.keyDown(window, { key: 'Process', keyCode: 229 })
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('Draft: ')
})

it('focuses the end of a quick-start prompt, including choosing the same prompt again', () => {
  function Hero() {
    const [value, setValue] = useState('Old draft')
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    return <>
      <HomeHero value={value} onChange={setValue} textareaRef={textareaRef} />
      <Composer {...props()} value={value} onChange={setValue} textareaRef={textareaRef} />
    </>
  }
  render(<Hero />)
  const input = screen.getByRole('textbox', { name: 'Task input' }) as HTMLTextAreaElement
  const start = screen.getByRole('button', { name: examples[0].label })
  fireEvent.click(start)
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe(examples[0].prompt)
  expect(input.selectionStart).toBe(input.value.length)
  input.setSelectionRange(0, 0)
  fireEvent.click(start)
  expect(input.selectionStart).toBe(input.value.length)
})


it('opens the context menu from the plus button or an @ trigger, and inserts a filtered option at the caret', () => {
  function Draft() {
    const [value, setValue] = useState('')
    return <Composer {...props()} value={value} onChange={setValue} />
  }
  render(<Draft />)
  const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Task input' })
  const add = screen.getByRole('button', { name: 'Add files and more' })
  fireEvent.click(add)
  expect(screen.getByRole('option', { name: 'Add files' })).toBeTruthy()
  fireEvent.keyDown(input, { key: 'Escape' })
  expect(add.getAttribute('aria-expanded')).toBe('false')
  fireEvent.change(input, { target: { value: 'Email a@b', selectionStart: 9, selectionEnd: 9 } })
  expect(screen.queryByRole('listbox')).toBeNull()
  const caret = 'Next: @trend'.length
  fireEvent.change(input, { target: { value: 'Next: @trend later', selectionStart: caret, selectionEnd: caret } })
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Chart a trend'])
  fireEvent.keyDown(input, { key: 'Enter' })
  const inserted = `Next: ${examples[2].prompt}`
  expect(input.value).toBe(`${inserted} later`)
  expect(input.selectionStart).toBe(inserted.length)
  expect(screen.queryByRole('listbox')).toBeNull()
})

it('adds selected text files to the draft through the context menu', async () => {
  function Draft() {
    const [value, setValue] = useState('')
    return <Composer {...props()} value={value} onChange={setValue} />
  }
  const { container } = render(<Draft />)
  const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Task input' })
  fireEvent.change(input, { target: { value: '@file' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  const bytes = new TextEncoder().encode('Hello from a file.')
  const file = Object.assign(new File([bytes], 'notes.txt', { type: 'text/plain' }), {
    arrayBuffer: async () => bytes.buffer,
  })
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } })
  await waitFor(() => expect(input.value).toBe('File: "notes.txt"\nHello from a file.'))
})

function SearchDraft({ onSubmit, onReference }: Pick<ComposerProps, 'onSubmit' | 'onReference'>) {
  const [value, setValue] = useState('Before draft after')
  return <Composer value={value} onChange={setValue} onSubmit={onSubmit} onReference={onReference}
    resourceOptions={[
      { kind: 'resource', id: 'sales', label: 'sales.csv', detail: 'CSV' },
      { kind: 'resource', id: 'costs', label: 'costs.csv', detail: 'CSV' },
    ]} />
}

it('filters quick starts without changing or submitting the draft and inserts at the original selection', () => {
  const onSubmit = vi.fn()
  render(<SearchDraft onSubmit={onSubmit} />)
  const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Task input' })
  const toggle = screen.getByRole('button', { name: 'Add files and more' })
  input.setSelectionRange(7, 12)
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(within(screen.getByRole('group', { name: 'Quick start' })).getAllByRole('option')).toHaveLength(4)
  expect(input.value).toBe('')
  fireEvent.change(input, { target: { value: 'no results expected' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSubmit).not.toHaveBeenCalled()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Send task' }).disabled).toBe(true)
  fireEvent.click(toggle)
  expect(input.value).toBe('Before draft after')
  expect([input.selectionStart, input.selectionEnd]).toEqual([7, 12])

  fireEvent.click(toggle)
  fireEvent.change(input, { target: { value: 'trend' } })
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Chart a trend'])
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input.value).toBe(`Before ${examples[2].prompt} after`)
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
})

it('filters current chat resources directly and keeps the draft when referencing a result', () => {
  const onReference = vi.fn()
  render(<SearchDraft onSubmit={vi.fn()} onReference={onReference} />)
  const input = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Task input' })
  fireEvent.click(screen.getByRole('button', { name: 'Add files and more' }))
  const add = screen.getByRole('group', { name: 'Add' })
  expect(within(add).getByRole('option', { name: 'Add files' })).toBeTruthy()
  expect(within(add).queryByRole('option', { name: 'Search files' })).toBeNull()
  fireEvent.change(input, { target: { value: 'sales' } })
  expect(screen.queryByRole('group', { name: 'Quick start' })).toBeNull()
  expect(screen.getAllByRole('option')).toHaveLength(1)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onReference).toHaveBeenCalledWith('sales')
  expect(input.value).toBe('Before draft after')
  expect(document.activeElement).toBe(input)
})
