// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { RecentChats } from './RecentChats'

it('marks only the current conversation and keeps every conversation switch enabled', () => {
  const chats = ['a', 'b'].map((id) => ({ id, title: `Chat ${id}` }))
  const html = renderToStaticMarkup(<RecentChats chats={chats} activeConversationId="b" onOpenChat={() => {}} onDeleteChat={() => true} />)
  expect(html.match(/aria-current="page"/g)).toHaveLength(1)
  expect(html).toContain('recent-chat-row active')
  expect(html).toMatch(/aria-current="page"[^>]*title="Chat b"/)
  expect(html).not.toContain('disabled')
})

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
})
afterEach(cleanup)

const chat = { id: 'a', title: 'Chat a' }
it('requires confirmation and restores focus after Cancel or Escape without deleting', () => {
  const onDelete = vi.fn(() => true)
  const onOpen = vi.fn()
  render(<RecentChats chats={[chat]} activeConversationId="a" onOpenChat={onOpen} onDeleteChat={onDelete} />)
  const trigger = screen.getByRole('button', { name: 'Delete chat: Chat a' })
  trigger.focus()
  fireEvent.click(trigger)
  expect(screen.getByRole('dialog', { name: 'Delete chat?' })).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }))
  expect(onDelete).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(trigger)
  fireEvent.click(trigger)
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(onDelete).not.toHaveBeenCalled()
  expect(onOpen).not.toHaveBeenCalled()
})
it('disables deletion while a response is running and closes on confirmation', () => {
  const onDelete = vi.fn(() => true)
  const props = { chats: [chat], activeConversationId: 'a', onOpenChat: () => {}, onDeleteChat: onDelete }
  const { rerender } = render(<RecentChats {...props} respondingIds={['a']} />)
  const trigger = screen.getByRole('button', { name: 'Delete chat: Chat a' })
  expect(trigger.hasAttribute('disabled')).toBe(true)
  rerender(<RecentChats {...props} />)
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  expect(onDelete).toHaveBeenCalledExactlyOnceWith('a')
  expect(screen.queryByRole('dialog')).toBeNull()
})
