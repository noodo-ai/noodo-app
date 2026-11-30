import { useCollapsibleResize } from '../../../shared/hooks/useCollapsibleResize'
import { MIN_SIDEBAR_WIDTH, getSidebarMaximum, resolveSidebarKeyboardResize } from '../resize'

export function useResizableSidebar(open: boolean, onExpand: () => void, onCollapse: () => void, width: number, setWidth: (width: number) => void) {
  const resize = useCollapsibleResize({
    open, width, min: MIN_SIDEBAR_WIDTH, direction: 1,
    getMaximum: () => getSidebarMaximum(window.innerWidth),
    getHost: () => document.querySelector<HTMLElement>('.app-shell'),
    cssVariable: '--sidebar-width',
    setWidth, onExpand, onCollapse,
  })
  const resizeByKeyboard = (direction: 'wider' | 'narrower') => {
    if (!open) {
      if (direction === 'wider') {
        setWidth(MIN_SIDEBAR_WIDTH)
        onExpand()
      }
      return
    }
    const next = resolveSidebarKeyboardResize(width, direction, window.innerWidth)
    setWidth(next.width)
    if (next.collapse) onCollapse()
  }
  return { width, ...resize, resizeByKeyboard }
}
