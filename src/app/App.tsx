import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useAssistant } from '../features/assistant/hooks/useAssistant'
import { Composer } from '../features/composer/components/Composer'
import { HomeHero } from '../features/composer/components/HomeHero'
import { ConversationView } from '../features/conversation/components/ConversationView'
import type { ContextOption } from '../features/composer/context'
import { ResourceDialog } from '../features/resources/components/ResourceDialog'
import { WorkspaceLibrary } from '../features/resources/components/WorkspaceLibrary'
import { useResourceViews } from '../features/resources/hooks/useResourceViews'
import { resourceLabel, type SavedResource } from '../features/resources/types'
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
  const resources = useResourceViews(chat.board, chat.selectedId, chat.setBoard)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const dropSurfaceRef = useRef<HTMLElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  const [enteringTurnId, setEnteringTurnId] = useState<string>()
  const [focusRequest, setFocusRequest] = useState(0)
  useLayoutEffect(() => {
    if (focusRequest) textarea.current?.focus({ preventScroll: true })
  }, [focusRequest])
  const [activePage, setActivePage] = useState<WorkspacePage>('agent')
  const agentVisible = activePage === 'agent'
  const panelVisible = agentVisible && panel.open
  const toggleSidebar = () => {
    if (!sidebar.expanded && window.innerWidth <= 900) panel.close()
    sidebar.toggle()
  }
  const openPanel = () => {
    if (window.innerWidth <= 900) sidebar.setExpanded(false)
    panel.openPanel(shellRef.current?.clientWidth)
  }
  const togglePanel = () => {
    if (panel.open) {
      panel.close()
    } else {
      openPanel()
    }
  }
  const resizePanelByKeyboard = (direction: 'wider' | 'narrower') => {
    panel.resizeByKeyboard(direction, (workspaceRef.current?.clientWidth ?? 706) - 6)
  }

  const closeCompactSidebar = () => {
    if (window.innerWidth <= 900) sidebar.setExpanded(false)
  }
  const newChat = () => {
    setEnteringTurnId(undefined)
    setActivePage('agent')
    chat.newChat()
    closeCompactSidebar()
  }
  const previewResource = (id: string) => {
    resources.select(id)
    openPanel()
  }
  const referenceResource = (id: string) => {
    try {
      chat.addReference(id)
      if (window.innerWidth <= 900) panel.close()
      setFocusRequest(request => request + 1)
    } catch (error) {
      resources.report(error instanceof Error ? error.message : 'The resource could not be referenced.')
    }
  }
  const useSaved = (entry: SavedResource) => {
    try {
      chat.addSavedResource(entry)
    } catch (error) {
      resources.report(error instanceof Error ? error.message : 'The saved resource could not be attached.')
      return
    }
    setEnteringTurnId(undefined)
    resources.closeSaved()
    setActivePage('agent')
    closeCompactSidebar()
    setFocusRequest(request => request + 1)
  }
  const resourceActions = { preview: previewResource, reference: referenceResource, save: resources.save, busy: chat.busy }
  const resourceOptions: ContextOption[] = Object.values(chat.board.items).map(resource => ({
    id: resource.id, kind: 'resource', label: resource.name,
    detail: `${resourceLabel(resource)} · ${resource.id.slice(0, 5)}`,
  }))
  const hasTurns = chat.turns.length > 0
  const composerProps = {
    value: chat.input,
    onChange: chat.setInput,
    onSubmit: () => {
      const sent = chat.send()
      if (!sent) return
      setEnteringTurnId(sent.turnId)
      if (!chat.selectedId) resources.leaveDraft(sent.conversationId)
    },
    textareaRef: textarea,
    dropSurfaceRef,
    dropEnabled: agentVisible,
    resourceOptions,
    references: chat.references.map(id => chat.board.items[id]).filter(Boolean),
    onAddFiles: chat.addFiles,
    onReference: chat.addReference,
    onRemoveReference: chat.removeReference,
    onPreviewReference: previewResource,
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
            if (page !== activePage) setEnteringTurnId(undefined)
            setActivePage(page)
            closeCompactSidebar()
            if (page === 'workspace' && window.innerWidth <= 900) panel.close()
          }}
          expanded={sidebar.expanded}
          onNewChat={newChat}
          onOpenRecentChat={(id) => {
            if (id !== chat.selectedId) setEnteringTurnId(undefined)
            chat.open(id)
            setActivePage('agent')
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
          <section ref={dropSurfaceRef} className="content-surface assistant-surface" aria-label="Agent" hidden={!agentVisible} inert={!agentVisible}>
            {hasTurns ? (
              <ConversationView turns={chat.turns} visible={agentVisible} board={chat.board} evaluator={resources.evaluator}
                resourceActions={resourceActions} onDecide={chat.decide} messagesRef={messagesRef}
                enteringTurnId={enteringTurnId}
                onEntranceEnd={id => setEnteringTurnId(current => current === id ? undefined : current)} />
            ) : <HomeHero value={chat.input} onChange={chat.setInput} textareaRef={textarea} />}
            <div className="agent-composer">
              {(chat.last?.status === 'stopped' || chat.last?.status === 'failed' && chat.last.resourceFailure) && (
                <button className="text-action retry-response" type="button" onClick={chat.retry}>Retry response</button>
              )}
              <Composer draftKey={chat.selectedId} messagesRef={messagesRef} {...composerProps} />
            </div>
          </section>
          {!agentVisible && (
            <WorkspaceLibrary {...resources.workspace} onOpen={resources.openSaved} onUse={useSaved} />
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
          <div className="right-panel-track">
            <RightPanel open={panelVisible} conversationId={chat.selectedId} board={chat.board} evaluator={resources.evaluator} selected={resources.selected}
              resourceActions={resourceActions} onBack={() => resources.select('')}
              previewActions={{
                onChange: resources.change, onReplay: resources.replay, onSource: resources.select,
                onExpand: () => resources.expand(resources.selected?.id),
              }} />
          </div>
        </main>
      </div>
      {agentVisible && resources.expanded && (
        <ResourceDialog board={chat.board} evaluator={resources.evaluator} resource={resources.expanded}
          actions={{ onChange: resources.change, onReplay: resources.replay, onSource: resources.expand }}
          onClose={() => resources.expand(undefined)} />
      )}
      {!agentVisible && resources.savedResource && resources.savedBoard && resources.savedEvaluator && (
        <ResourceDialog board={resources.savedBoard} evaluator={resources.savedEvaluator} resource={resources.savedResource}
          actions={{ onSource: resources.chooseSavedSource }} onClose={resources.closeSaved} />
      )}
      <ToastRegion messages={[
        ...chat.conversations.flatMap(conversation => {
          const failed = conversation.turns.at(-1)
          return failed?.error ? [{ id: failed.id, message: failed.error }] : []
        }),
        ...(resources.notice ? [resources.notice] : []),
      ]} />
    </div>
  )
}
