import { useCollapsibleResize } from '../../../shared/hooks/useCollapsibleResize'
import { MIN_PANEL_WIDTH, getPanelMaximum, resolvePanelKeyboardResize } from '../resize'

export function useResizablePanel(open: boolean, onExpand: () => void, onCollapse: () => void, savedWidth: number | null, setWidth: (width: number) => void) {
  const width = savedWidth ?? (window.innerWidth > 900 ? Math.max(MIN_PANEL_WIDTH, (window.innerWidth - 76) / 2) : 340)
  const resize = useCollapsibleResize({
    open, width, min: MIN_PANEL_WIDTH, direction: -1,
    getMaximum: () => getPanelMaximum((document.querySelector<HTMLElement>('.workspace')?.getBoundingClientRect().width ?? window.innerWidth - 70) - 6),
    getHost: () => document.querySelector<HTMLElement>('.workspace'),
    cssVariable: '--right-panel-width',
    setWidth, onExpand, onCollapse,
  })
  const resizeByKeyboard = (direction: 'wider' | 'narrower', workspaceWidth: number) => {
    if (!open) {
      if (direction === 'wider') {
        setWidth(MIN_PANEL_WIDTH)
        onExpand()
      }
      return
    }
    setWidth(resolvePanelKeyboardResize(width, direction, workspaceWidth))
  }
  return { width, setWidth, ...resize, resizeByKeyboard }
}
