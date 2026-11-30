import { createLucideIcon, PanelLeft, PanelLeftClose, PanelLeftOpen, PanelRight, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { NoodoMark } from '../../../shared/components/NoodoMark'

// Lucide 1.66 paths, composed with the installed Lucide renderer until the package is upgraded.
const SquarePaddingLeft = createLucideIcon('SquarePaddingLeft', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2', key: 'outline' }],
  ['path', { d: 'M7 16V8', key: 'padding' }],
])
const SquarePaddingRight = createLucideIcon('SquarePaddingRight', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2', key: 'outline' }],
  ['path', { d: 'M17 16V8', key: 'padding' }],
])

export interface WorkspaceHeaderProps {
  sidebarExpanded: boolean
  panelOpen: boolean
  onNewChat: () => void
  onToggleSidebar: () => void
  onTogglePanel: () => void
  showRightPanelControl?: boolean
}

export function WorkspaceHeader({ sidebarExpanded, panelOpen, onNewChat, onToggleSidebar, onTogglePanel, showRightPanelControl = true }: WorkspaceHeaderProps) {
  return (
    <header className="workspace-header">
      <div className="workspace-header-start">
        <button type="button" className="brand-button" aria-label="Start a new chat" onClick={onNewChat}>
          <NoodoMark label="NOODO" />
        </button>
        <button
          type="button"
          className="frame-icon-button sidebar-toggle"
          aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Open sidebar'}
          aria-expanded={sidebarExpanded}
          aria-controls="workspace-sidebar-content"
          title={sidebarExpanded ? 'Collapse sidebar' : 'Open sidebar'}
          onClick={onToggleSidebar}
        >
          <span className="panel-toggle-default">{sidebarExpanded ? <PanelLeft size={18} strokeWidth={1.6} /> : <SquarePaddingLeft size={18} strokeWidth={1.6} />}</span>
          <span className="panel-toggle-action">{sidebarExpanded ? <PanelLeftClose size={18} strokeWidth={1.6} /> : <PanelLeftOpen size={18} strokeWidth={1.6} />}</span>
        </button>
      </div>
      {showRightPanelControl && <button
        type="button"
        className="frame-icon-button panel-toggle"
        aria-label={panelOpen ? 'Close right panel' : 'Open right panel'}
        aria-expanded={panelOpen}
        aria-controls="workspace-right-panel"
        title={panelOpen ? 'Close right panel' : 'Open right panel'}
        onClick={onTogglePanel}
      >
        <span className="panel-toggle-default">{panelOpen ? <PanelRight size={18} strokeWidth={1.6} /> : <SquarePaddingRight size={18} strokeWidth={1.6} />}</span>
        <span className="panel-toggle-action">{panelOpen ? <PanelRightClose size={18} strokeWidth={1.6} /> : <PanelRightOpen size={18} strokeWidth={1.6} />}</span>
      </button>}
    </header>
  )
}
