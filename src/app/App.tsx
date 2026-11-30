import { useRef, useState, type CSSProperties } from 'react'
import { useAssistant } from '../features/assistant/hooks/useAssistant'
import { Composer } from '../features/composer/components/Composer'
import { HomeHero } from '../features/composer/components/HomeHero'
import { ConversationView } from '../features/conversation/components/ConversationView'
import { Sidebar } from '../features/navigation/components/Sidebar'
import { RightPanel } from '../features/workspace-panel/components/RightPanel'
import { MIN_PANEL_WIDTH } from '../features/workspace-panel/resize'
import { WorkspaceHeader } from '../features/workspace/components/WorkspaceHeader'
import { useTheme } from '../features/workspace/hooks/useTheme'
import { useWorkspaceController } from '../features/workspace/hooks/useWorkspaceController'
import type { WorkspacePage } from '../features/workspace/data'
import { ResizeHandle } from '../shared/components/ResizeHandle'
import { ToastRegion } from '../shared/components/Toast'

export default function App() {
  const { theme, toggleTheme } = useTheme()
  const shellRef = useRef<HTMLDivElement>(null)
  const workspaceRef = useRef<HTMLElement>(null)
  const { sidebar, panel } = useWorkspaceController()
  const chat = useAssistant()
  const [activePage, setActivePage] = useState<WorkspacePage>('agent')
  const agentVisible = activePage === 'agent'
  const panelVisible = agentVisible && panel.open
  const toggleSidebar = () => {
    if (!sidebar.expanded && window.innerWidth <= 900) panel.close()
    sidebar.toggle()
  }
  const togglePanel = () => {
    if (panel.open) {
      panel.close()
    } else {
      if (window.innerWidth <= 900) sidebar.setExpanded(false)
      panel.openPanel(shellRef.current?.clientWidth)
    }
  }
  const resizePanelByKeyboard = (direction: 'wider' | 'narrower') => {
    panel.resizeByKeyboard(direction, (workspaceRef.current?.clientWidth ?? 706) - 6)
  }

  const closeCompactSidebar = () => {
    if (window.innerWidth <= 900) sidebar.setExpanded(false)
  }
  const newChat = () => {
    setActivePage('agent')
    chat.newChat()
    closeCompactSidebar()
  }
  const composerProps = {
    value: chat.input,
    onChange: chat.setInput,
    onSubmit: chat.send,
    busy: chat.busy,
    onCancel: chat.cancel,
  }

  return (
    <div ref={shellRef} className={`app-shell ${sidebar.expanded ? 'sidebar-expanded' : ''}`} style={{ '--sidebar-width': `${sidebar.width}px` } as CSSProperties}>
      <WorkspaceHeader
        sidebarExpanded={sidebar.expanded}
        onNewChat={newChat}
        onToggleSidebar={toggleSidebar}
        panelOpen={panelVisible}
        showRightPanelControl={agentVisible}
        onTogglePanel={togglePanel}
      />
      <div className="workspace-layout">
        <Sidebar
          theme={theme}
          onToggleTheme={toggleTheme}
          activePage={activePage}
          onSelectPage={(page) => {
            setActivePage(page)
            closeCompactSidebar()
            if (page === 'workspace' && window.innerWidth <= 900) panel.close()
          }}
          expanded={sidebar.expanded}
          onNewChat={newChat}
          onOpenRecentChat={(id) => {
            chat.open(id)
            closeCompactSidebar()
          }}
          onDeleteChat={chat.deleteConversation}
          respondingIds={chat.respondingIds}
          chats={chat.conversations}
          activeConversationId={chat.selectedId}
          isResizing={sidebar.isResizing}
          width={sidebar.width}
          onStartResize={sidebar.startResizing}
          onResizeByKeyboard={sidebar.resizeByKeyboard}
        />
        <button type="button" className="sidebar-backdrop" aria-label="Close navigation"
          aria-hidden={!sidebar.expanded} inert={!sidebar.expanded} tabIndex={-1}
          onClick={() => sidebar.setExpanded(false)}
        />
        <main ref={workspaceRef} className={`workspace ${panelVisible ? 'right-panel-open' : ''}`}
          style={{ '--right-panel-width': `${panel.width}px` } as CSSProperties}>
          <section className="content-surface assistant-surface" aria-label="Agent" hidden={!agentVisible} inert={!agentVisible}>
            {chat.turns.length ? (
              <section className="chat-view assistant-chat">
                <ConversationView turns={chat.turns} visible={agentVisible} />
                <div className="chat-composer">
                  {chat.last?.status === 'stopped' && (
                    <button className="text-action retry-response" type="button" onClick={chat.retry}>Retry response</button>
                  )}
                  <Composer key={chat.selectedId} compact {...composerProps} />
                </div>
              </section>
            ) : <HomeHero {...composerProps} />}
          </section>
          {!agentVisible && (
            <section className="content-surface workspace-empty" aria-labelledby="workspace-title">
              <h1 id="workspace-title">Workspace</h1>
              <p>Nothing here yet.</p>
            </section>
          )}
          {agentVisible && (
            <ResizeHandle className={`panel-resizer ${panel.open ? '' : 'collapsed'}`}
              label="Resize right panel"
              value={panel.open ? panel.width : 0}
              min={panel.open ? MIN_PANEL_WIDTH : 0}
              active={panel.isResizing}
              widerKey="ArrowLeft"
              narrowerKey="ArrowRight"
              onStart={panel.startResizing}
              onResizeByKeyboard={resizePanelByKeyboard}
              onExpand={panel.open ? undefined : () => resizePanelByKeyboard('wider')}
            />
          )}
          <div className="right-panel-track"><RightPanel open={panelVisible} /></div>
        </main>
      </div>
      <ToastRegion messages={chat.conversations.flatMap(conversation => {
        const failed = conversation.turns.at(-1)
        return failed?.error ? [{ id: failed.id, message: failed.error }] : []
      })} />
    </div>
  )
}
