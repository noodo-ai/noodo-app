import { IconButton } from '../../../shared/components/IconButton'
import type { ReactNode } from 'react'
import type { Theme } from '../../workspace/hooks/useTheme'
import { Moon, Sun, Sparkle, Sparkles } from 'lucide-react'
import type { ResizePointer } from '../../../shared/hooks/useCollapsibleResize'
import { ResizeHandle } from '../../../shared/components/ResizeHandle'
import type { Conversation } from '../../assistant/types'
import { COLLAPSED_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH } from '../resize'
import { RecentChats } from './RecentChats'
import { workspaceNavigation, type WorkspacePage } from '../../workspace/data'

export interface SidebarProps {
  theme: Theme
  onToggleTheme: () => void
  onOpenAccount: () => void
  accountOpen: boolean
  username?: string
  activePage: WorkspacePage
  onSelectPage: (page: WorkspacePage) => void
  expanded: boolean
  resourceFilters?: ReactNode
  onNewChat: () => void
  onOpenRecentChat: (id: string) => void
  onDeleteChat: (id: string) => boolean
  respondingIds?: string[]
  chats: Conversation[]
  activeConversationId: string | null
  isResizing: boolean
  width: number
  onStartResize: (event: ResizePointer) => void
  onResizeByKeyboard: (direction: 'wider' | 'narrower') => void
}

export function Sidebar({
  expanded, resourceFilters, onNewChat, onOpenRecentChat, onDeleteChat,
  respondingIds, chats, activeConversationId,
  isResizing, width, onStartResize, onResizeByKeyboard,
  activePage, onSelectPage, theme, onToggleTheme, onOpenAccount, accountOpen, username,
}: SidebarProps) {
  return (
    <div className={`sidebar-region ${expanded ? 'expanded' : ''}`}>
      <aside id="workspace-navigation" className={`sidebar ${expanded ? 'expanded' : ''}`} aria-label="Workspace navigation">
        <div className="navigation-rail">
          <nav className="rail-links" aria-label="Primary navigation">
            {workspaceNavigation.map(({ id, label, icon: Icon }) => (
              <IconButton key={id} type="button" tooltipSide="right" className={`rail-button ${activePage === id ? 'active' : ''}`}
                label={label} aria-current={activePage === id ? 'page' : undefined}
                aria-controls={activePage === id ? 'workspace-sidebar-content' : undefined}
                aria-expanded={activePage === id ? expanded : undefined}
                onClick={() => onSelectPage(id)}>
                <Icon size={19} strokeWidth={1.65} aria-hidden="true" />
              </IconButton>
            ))}
          </nav>
          <div className="rail-actions">
            <IconButton type="button" tooltipSide="right" className="rail-button"
              label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={onToggleTheme}>
              {theme === 'dark' ? <Sun size={19} strokeWidth={1.65} aria-hidden="true" /> : <Moon size={19} strokeWidth={1.65} aria-hidden="true" />}
            </IconButton>
            <IconButton type="button" tooltipSide="right" className="rail-button user-button" label="User"
              aria-haspopup="dialog" aria-expanded={accountOpen}
              onClick={event => {
                event.currentTarget.focus({ preventScroll: true })
                onOpenAccount()
              }}>
              <span className="avatar" aria-hidden="true">{username?.[0]?.toUpperCase() ?? '?'}</span>
            </IconButton>
          </div>
        </div>
        <div id="workspace-sidebar-content" className="sidebar-content" aria-hidden={!expanded} inert={!expanded}>
          <div className="sidebar-scroll">
            {activePage === 'agent' ? (
              <>
                <div className="nav-group">
                  <button
                    type="button"
                    className={`nav-item nav-item-new-chat ${activeConversationId === null ? 'active' : ''}`}
                    aria-label="New chat"
                    aria-current={activeConversationId === null ? 'page' : undefined}
                    onClick={onNewChat}
                  >
                    <span className="new-chat-icon" aria-hidden="true">
                      <Sparkle className="new-chat-icon-default" size={17} strokeWidth={1.65} />
                      <Sparkles className="new-chat-icon-hover" size={17} strokeWidth={1.65} />
                    </span>
                    <span className="nav-label">New chat</span>
                  </button>
                </div>
                <RecentChats
                  onDeleteChat={onDeleteChat}
                  respondingIds={respondingIds}
                  chats={chats}
                  activeConversationId={activeConversationId}
                  onOpenChat={onOpenRecentChat}
                />
              </>
            ) : resourceFilters}
          </div>
        </div>
      </aside>
      <ResizeHandle
        className="sidebar-resizer"
        label="Resize sidebar"
        value={expanded ? width : COLLAPSED_SIDEBAR_WIDTH}
        min={expanded ? MIN_SIDEBAR_WIDTH : COLLAPSED_SIDEBAR_WIDTH}
        max={MAX_SIDEBAR_WIDTH}
        active={isResizing}
        widerKey="ArrowRight"
        narrowerKey="ArrowLeft"
        onStart={onStartResize}
        onResizeByKeyboard={onResizeByKeyboard}
        onExpand={expanded ? undefined : () => onResizeByKeyboard('wider')}
      />
    </div>
  )
}
