import { useResizableSidebar } from '../../navigation/hooks/useResizableSidebar'
import { useResizablePanel } from '../../workspace-panel/hooks/useResizablePanel'
import { MIN_PANEL_WIDTH, getPanelMaximum } from '../../workspace-panel/resize'
import { COLLAPSED_SIDEBAR_WIDTH } from '../../navigation/resize'
import { useWorkspaceLayoutPreferences } from './useWorkspaceLayoutPreferences'

export function useWorkspaceController() {
  const { sidebarExpanded, setSidebarExpanded, rightPanelOpen, setRightPanelOpen,
    sidebarWidth, setSidebarWidth, rightPanelWidth, setRightPanelWidth } =
    useWorkspaceLayoutPreferences()
  const sidebarResize = useResizableSidebar(sidebarExpanded, () => setSidebarExpanded(true), () => setSidebarExpanded(false), sidebarWidth, setSidebarWidth)
  const panel = useResizablePanel(rightPanelOpen, () => setRightPanelOpen(true), () => setRightPanelOpen(false), rightPanelWidth, setRightPanelWidth)

  const openRightPanel = (appShellWidth?: number) => {
    if (!rightPanelOpen && window.innerWidth > 900) {
      const sidebarMargin =
        COLLAPSED_SIDEBAR_WIDTH + (sidebarExpanded ? sidebarResize.width : 0) + 6
      const workspaceWidth = (appShellWidth ?? window.innerWidth) - 12 - sidebarMargin
      const preferredWidth = rightPanelWidth ?? (workspaceWidth - 6) / 2
      panel.setWidth(Math.max(MIN_PANEL_WIDTH, Math.min(getPanelMaximum(workspaceWidth - 6), preferredWidth)))
    }
    setRightPanelOpen(true)
  }

  return {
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
