import { useSyncExternalStore } from 'react'
import { useResizableSidebar } from '../../navigation/hooks/useResizableSidebar'
import { useResizablePanel } from '../../workspace-panel/hooks/useResizablePanel'
import { MIN_PANEL_WIDTH, getPanelMaximum } from '../../workspace-panel/resize'
import { COLLAPSED_SIDEBAR_WIDTH } from '../../navigation/resize'
import { useWorkspaceLayoutPreferences } from './useWorkspaceLayoutPreferences'

function subscribeToViewport(onChange: () => void) {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

function isCompactViewport() {
  return window.innerWidth <= 900
}

export function useWorkspaceController(agentVisible: boolean) {
  const compact = useSyncExternalStore(subscribeToViewport, isCompactViewport)
  const { sidebarExpanded, setSidebarExpanded, rightPanelOpen, setRightPanelOpen,
    sidebarWidth, setSidebarWidth, rightPanelWidth, setRightPanelWidth } =
    useWorkspaceLayoutPreferences()
  // Keep the open resource panel reachable when a desktop layout becomes compact.
  if (compact && agentVisible && sidebarExpanded && rightPanelOpen) setSidebarExpanded(false)

  const sidebarResize = useResizableSidebar(sidebarExpanded, () => setSidebarExpanded(true), () => setSidebarExpanded(false), sidebarWidth, setSidebarWidth)
  const panel = useResizablePanel(rightPanelOpen, () => setRightPanelOpen(true), () => setRightPanelOpen(false), rightPanelWidth, setRightPanelWidth)

  const openRightPanel = (appShellWidth?: number) => {
    if (!rightPanelOpen && !compact) {
      const sidebarMargin =
        COLLAPSED_SIDEBAR_WIDTH + (sidebarExpanded ? sidebarResize.width : 0) + 6
      const workspaceWidth = (appShellWidth ?? window.innerWidth) - 12 - sidebarMargin
      const preferredWidth = rightPanelWidth ?? (workspaceWidth - 6) / 2
      panel.setWidth(Math.max(MIN_PANEL_WIDTH, Math.min(getPanelMaximum(workspaceWidth - 6), preferredWidth)))
    }
    setRightPanelOpen(true)
  }

  return {
    compact,
    sidebar: {
      ...sidebarResize,
      expanded: sidebarExpanded,
      setExpanded: setSidebarExpanded,
      toggle: () => setSidebarExpanded((expanded) => !expanded),
    },
    panel: {
      ...panel,
      open: rightPanelOpen,
      openPanel: openRightPanel,
      close: () => setRightPanelOpen(false),
    },
  }
}
