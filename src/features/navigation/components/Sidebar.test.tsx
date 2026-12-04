// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Sidebar, type SidebarProps } from './Sidebar'

afterEach(cleanup)

const sidebarProps: SidebarProps = {
  theme: 'dark', onToggleTheme: () => {},
  activePage: 'agent', onSelectPage: () => {},
  expanded: true, accountOpen: false, onOpenAccount: () => {},
  onDeleteChat: () => true,
  onNewChat: () => {}, onOpenRecentChat: () => {}, chats: [], activeConversationId: null,
  isResizing: false, width: 240, onStartResize: () => {}, onResizeByKeyboard: () => {},
}

it('keeps icon actions available while collapsed without opening on hover', () => {
  vi.useFakeTimers()
  const onSelectPage = vi.fn()
  const { container } = render(<Sidebar {...sidebarProps} expanded={false} onSelectPage={onSelectPage} />)
  fireEvent.pointerEnter(screen.getByRole('complementary', { name: 'Workspace navigation' }))
  vi.advanceTimersByTime(500)
  expect(container.querySelector('.sidebar-region')?.classList.contains('expanded')).toBe(false)
  expect(screen.queryByRole('heading', { name: 'Recent' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'User' }).disabled).toBe(false)
  expect(screen.queryByRole('button', { name: 'New chat' })).toBeNull()
  const content = container.querySelector('#workspace-sidebar-content')!
  expect(content.getAttribute('aria-hidden')).toBe('true')
  expect(content.hasAttribute('inert')).toBe(true)
  expect(content.hasAttribute('hidden')).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Agent' }))
  expect(onSelectPage).toHaveBeenCalledWith('agent')
  vi.useRealTimers()
})

it('activates New chat when selecting the draft and deactivates it when selecting a conversation', () => {
  function Navigation() {
    const [selected, setSelected] = useState<string | null>('a')
    return <Sidebar
      {...sidebarProps}
      expanded
      onNewChat={() => setSelected(null)} onOpenRecentChat={setSelected}
      chats={[{ id: 'a', title: 'Chat A' }]}
      activeConversationId={selected}
      isResizing={false} width={240} onStartResize={() => {}} onResizeByKeyboard={() => {}}
    />
  }
  render(<Navigation />)
  const draft = screen.getByRole('button', { name: 'New chat' })
  const chat = screen.getByRole('button', { name: 'Chat A' })
  expect(draft.getAttribute('aria-current')).toBeNull()
  fireEvent.click(draft)
  expect(draft.classList.contains('active')).toBe(true)
  expect(draft.getAttribute('aria-current')).toBe('page')
  expect(chat.getAttribute('aria-current')).toBeNull()
  fireEvent.click(draft)
  expect(draft.getAttribute('aria-current')).toBe('page')
  fireEvent.click(chat)
  expect(draft.classList.contains('active')).toBe(false)
  expect(draft.getAttribute('aria-current')).toBeNull()
  expect(chat.getAttribute('aria-current')).toBe('page')
})


it('exposes only Agent and Resources as primary destinations', () => {
  render(<Sidebar {...sidebarProps} activePage="resources" />)
  const navigation = screen.getByRole('navigation', { name: 'Primary navigation' })
  expect([...navigation.querySelectorAll('button')].map(button => button.getAttribute('aria-label')))
    .toEqual(['Agent', 'Resources'])
  expect(screen.getByRole('button', { name: 'Resources' }).getAttribute('aria-current')).toBe('page')
  expect(screen.queryByRole('button', { name: 'New chat' })).toBeNull()
})


it('opens the account dialog from the User button', () => {
  const onOpenAccount = vi.fn()
  render(<Sidebar {...sidebarProps} onOpenAccount={onOpenAccount} />)
  const user = screen.getByRole('button', { name: 'User' })
  fireEvent.click(user)
  expect(user.getAttribute('aria-haspopup')).toBe('dialog')
  expect(onOpenAccount).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(user)
})
