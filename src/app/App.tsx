import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { AccountDataNotice } from '../features/account/components/AccountDataNotice'
import { useAccountData } from '../features/account/useAccountData'
import { AccountDialog } from '../features/account/components/AccountDialog'
import { useAccount } from '../features/account/useAccount'
import { canRetry, useAssistant } from '../features/assistant/hooks/useAssistant'
import { Composer } from '../features/composer/components/Composer'
import { HomeHero } from '../features/composer/components/HomeHero'
import { ConversationView } from '../features/conversation/components/ConversationView'
import type { ContextOption } from '../features/composer/context'
import { ResourceDialog } from '../features/resources/components/ResourceDialog'
import { ResourceLibrary } from '../features/resources/components/ResourceLibrary'
import { ResourceFilterSidebar } from '../features/resources/components/ResourceFilterSidebar'
import { useLibraryFilters } from '../features/resources/hooks/useLibraryFilters'
import { useResourceViews } from '../features/resources/hooks/useResourceViews'
import { EMPTY_BOARD, resourceLabel, type SavedResource } from '../features/resources/types'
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
  const [activePage, setActivePage] = useState<WorkspacePage>('agent')
  const agentVisible = activePage === 'agent'
  const { compact, sidebar, panel } = useWorkspaceController(agentVisible)
  const account = useAccount()
  const sync = useAccountData(account.user?.username, account.requireSignIn)
  const chat = useAssistant(sync.data, sync.setData, account.user?.username, account.requireSignIn)
  const resources = useResourceViews(chat.board, chat.selectedId, chat.setBoard, sync.setData)
  const privateHidden = !!sync.owner && !sync.ready
  const loadingData = !!account.user && !sync.ready
  const resetChatViews = () => {
    chat.resetSession()
    resources.resetChatViews()
    setEnteringTurnId(undefined)
  }
  const textarea = useRef<HTMLTextAreaElement>(null)
  const dropSurfaceRef = useRef<HTMLElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  const [enteringTurnId, setEnteringTurnId] = useState<string>()
  const [focusRequest, setFocusRequest] = useState(0)
  useLayoutEffect(() => {
    if (focusRequest) textarea.current?.focus({ preventScroll: true })
  }, [focusRequest])
  const saved = sync.ready ? sync.data.saved : []
  const filters = useLibraryFilters(saved, sync.scope)
  const filterHeading = useRef<HTMLHeadingElement>(null)
  const filterOpener = useRef<HTMLButtonElement>(null)
  const filterFocus = useRef(false)
  useLayoutEffect(() => {
    if (!filterFocus.current) return
    filterFocus.current = false
    const target = sidebar.expanded ? filterHeading.current : filterOpener.current
    target?.focus({ preventScroll: true })
  }, [sidebar.expanded])
  const openFilters = () => {
    filterFocus.current = true
    sidebar.setExpanded(true)
  }
  const closeFilters = () => {
    filterFocus.current = true
    sidebar.setExpanded(false)
  }
  const panelAvailable = agentVisible && !privateHidden
  const agentPanelOpen = !privateHidden && panel.open
  const workspaceMode = agentVisible
    ? (agentPanelOpen ? 'right-panel-open' : '')
    : (agentPanelOpen ? 'resources-active' : 'resources-active resources-instant')
  const panelVisible = agentVisible && agentPanelOpen
  const chatInactive = !agentVisible || privateHidden || (compact && panelVisible)
  const toggleSidebar = () => {
    if (agentVisible && !sidebar.expanded && compact) panel.close()
    sidebar.toggle()
  }
  const openPanel = () => {
    if (compact) sidebar.setExpanded(false)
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
    if (compact) sidebar.setExpanded(false)
  }
  const newChat = () => {
    setEnteringTurnId(undefined)
    setActivePage('agent')
    chat.newChat()
    resources.clearDraftPreview()
    closeCompactSidebar()
  }
  const previewResource = (id: string) => {
    resources.select(id)
    openPanel()
  }
  const referenceResource = (id: string) => {
    try {
      chat.addReference(id)
      if (compact) panel.close()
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
    resources.clearDraftPreview()
    if (compact) panel.close()
    setActivePage('agent')
    closeCompactSidebar()
    setFocusRequest(request => request + 1)
  }
  const libraryProps = {
    saved, ready: sync.ready, signedIn: !!account.user,
    onOpen: resources.openSaved, onUse: useSaved, onDelete: resources.removeSaved,
  }
  const saveResource = (id: string) => {
    const sourceChat = chat.conversations.find(conversation => conversation.id === chat.selectedId)
    const source = sourceChat ? { id: sourceChat.id, title: sourceChat.title } : null
    if (resources.save(id, sync.ready, source) && !account.user) account.open()
  }
  const resourceActions = { preview: previewResource, reference: referenceResource, save: saveResource, busy: chat.busy }
  const resourceOptions: ContextOption[] = Object.values(chat.board.items).map(resource => ({
    id: resource.id, kind: 'resource', label: resource.name,
    detail: `${resourceLabel(resource)} · ${resource.id.slice(0, 5)}`,
  }))
  const hasTurns = !privateHidden && chat.turns.length > 0
  const composerProps = {
    value: privateHidden ? '' : chat.input,
    onChange: chat.setInput,
    onSubmit: () => {
      if (!account.user) {
        account.open()
        return
      }
      if (!sync.ready) return
      const sent = chat.send()
      if (!sent) return
      setEnteringTurnId(sent.turnId)
      if (!chat.selectedId) resources.leaveDraft(sent.conversationId)
    },
    textareaRef: textarea,
    dropSurfaceRef,
    disabled: privateHidden || !sync.draftsReady,
    submitDisabled: loadingData,
    dropEnabled: !chatInactive && sync.draftsReady,
    resourceOptions,
    references: privateHidden ? [] : chat.references.map(id => chat.board.items[id]).filter(Boolean),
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
        showRightPanelControl={panelAvailable}
        onTogglePanel={togglePanel}
      />
      <div className="workspace-layout">
        <Sidebar
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenAccount={account.open}
          accountOpen={account.dialogOpen}
          username={account.user?.username}
          activePage={activePage}
          onSelectPage={(page) => {
            if (page === activePage) {
              toggleSidebar()
              return
            }
            if (page !== activePage) setEnteringTurnId(undefined)
            setActivePage(page)
            closeCompactSidebar()
          }}
          expanded={sidebar.expanded}
          resourceFilters={sync.ready && <ResourceFilterSidebar key={sync.scope} filters={filters}
            headingRef={filterHeading} onDone={compact ? closeFilters : undefined} />}
          onNewChat={newChat}
          onOpenRecentChat={(id) => {
            if (id !== chat.selectedId) setEnteringTurnId(undefined)
            chat.open(id)
            setActivePage('agent')
            closeCompactSidebar()
          }}
          onDeleteChat={chat.deleteConversation}
          respondingIds={privateHidden ? [] : chat.respondingIds}
          chats={privateHidden ? [] : chat.conversations}
          activeConversationId={privateHidden ? null : chat.selectedId}
          isResizing={sidebar.isResizing}
          width={sidebar.width}
          onStartResize={sidebar.startResizing}
          onResizeByKeyboard={sidebar.resizeByKeyboard}
        />
        <button type="button" className="sidebar-backdrop" aria-label="Close navigation"
          aria-hidden={!sidebar.expanded} inert={!sidebar.expanded} tabIndex={-1}
          onClick={agentVisible ? () => sidebar.setExpanded(false) : closeFilters}
        />
        <main ref={workspaceRef} className={`workspace ${workspaceMode}`}
          inert={!agentVisible && compact && sidebar.expanded}
          style={{ '--right-panel-width': `${panel.width}px` } as CSSProperties}>
          <AccountDataNotice issue={account.user ? sync.issue : undefined} loading={loadingData}
            onSignIn={privateHidden && !account.user ? account.open : undefined} onRetry={() => {
              if (sync.issue?.kind === 'conflict') resetChatViews()
              sync.retry()
            }} />
          <div className="assistant-track">
            <section ref={dropSurfaceRef} className="content-surface assistant-surface" aria-label="Agent"
              hidden={privateHidden} aria-hidden={chatInactive} inert={chatInactive}>
              {hasTurns ? (
                <ConversationView turns={chat.turns} visible={agentVisible} board={chat.board} evaluator={resources.evaluator}
                  resourceActions={resourceActions} onDecide={chat.decide} messagesRef={messagesRef}
                  enteringTurnId={enteringTurnId}
                  onEntranceEnd={id => setEnteringTurnId(current => current === id ? undefined : current)} />
              ) : <HomeHero value={privateHidden ? '' : chat.input} onChange={chat.setInput} textareaRef={textarea} />}
              <div className="agent-composer">
                {!privateHidden && canRetry(chat.last) && (
                  <button className="text-action retry-response" type="button"
                    onClick={sync.ready ? chat.retry : account.open}>Retry response</button>
                )}
                <Composer draftKey={`${sync.scope}:${chat.selectedId ?? 'draft'}`} messagesRef={messagesRef} {...composerProps} />
              </div>
            </section>
          </div>
          {panelAvailable && (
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
            <div className="workspace-right-surface">
              <RightPanel open={panelVisible} conversationId={privateHidden ? null : chat.selectedId} board={privateHidden ? EMPTY_BOARD : chat.board}
                library={!chat.selectedId && <ResourceLibrary key={sync.scope} inPanel active={panelVisible} {...libraryProps} />}
                evaluator={resources.evaluator} selected={privateHidden ? undefined : resources.selected}
                resourceActions={resourceActions} onBack={() => resources.select('')}
                previewActions={{
                  onChange: resources.change, onSource: resources.select,
                  onExpand: () => resources.expand(resources.selected?.id),
                }} />
              <ResourceLibrary key={sync.scope} active={!agentVisible} filters={filters}
                filterOpenerRef={filterOpener} onOpenFilters={sidebar.expanded ? undefined : openFilters}
                {...libraryProps} />
            </div>
          </div>
        </main>
      </div>
      {!privateHidden && agentVisible && resources.expanded && (
        <ResourceDialog board={chat.board} evaluator={resources.evaluator} resource={resources.expanded}
          actions={{ onChange: resources.change, onSource: resources.expand }}
          onClose={() => resources.expand(undefined)} />
      )}
      {sync.ready && resources.savedResource && resources.savedBoard && resources.savedEvaluator && (
        <ResourceDialog board={resources.savedBoard} evaluator={resources.savedEvaluator} resource={resources.savedResource}
          actions={{ onSource: resources.chooseSavedSource }} onClose={resources.closeSaved} />
      )}
      {account.dialogOpen && (
        <AccountDialog user={account.user} checking={account.checking} onAuthenticate={async (mode, username, password) => {
          const user = await account.authenticate(mode, username, password)
          if (sync.owner && sync.owner !== user.username) {
            resetChatViews()
            sync.clear()
          }
        }}
          canDiscardOnSignOut={sync.dirty && !!sync.issue}
          onSignOut={async discardUnsaved => {
            if (!discardUnsaved) {
              if (chat.respondingIds.length) flushSync(chat.stopAll)
              await sync.flush()
            }
            await account.signOut()
            resetChatViews()
            sync.clear()
          }} onClose={account.close} />
      )}
      <ToastRegion messages={[
        ...(privateHidden ? [] : chat.conversations).flatMap(conversation => {
          const failed = conversation.turns.at(-1)
          return failed?.error ? [{ id: failed.id, message: failed.error }] : []
        }),
        ...(!privateHidden && resources.notice ? [resources.notice] : []),
      ]} />
    </div>
  )
}
