import { useEffect, useRef, useState } from 'react'

export const PANEL_DRAG_THRESHOLD = 48
export type ResizePointer = Pick<PointerEvent, 'clientX' | 'pointerId'> & { currentTarget?: HTMLElement }

interface CollapsibleResizeOptions {
  open: boolean
  width: number
  min: number
  direction: 1 | -1
  getMaximum: () => number
  getHost: () => HTMLElement | null
  cssVariable: '--sidebar-width' | '--right-panel-width'
  setWidth: (width: number) => void
  onExpand: () => void
  onCollapse: () => void
}

export function useCollapsibleResize({ open, width, min, direction, getMaximum, getHost, cssVariable, setWidth, onExpand, onCollapse }: CollapsibleResizeOptions) {
  const [isResizing, setResizing] = useState(false)
  const cleanupRef = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanupRef.current?.(), [])

  const startResizing = (event: ResizePointer) => {
    if (cleanupRef.current) return
    const host = getHost()
    const handle = event.currentTarget
    const maximum = getMaximum()
    const startingWidth = Math.min(maximum, width)
    let finalWidth = startingWidth
    let moved = false
    let frame: number | null = null
    const applyWidth = () => {
      host?.style.setProperty(cssVariable, `${finalWidth}px`)
      handle?.setAttribute('aria-valuenow', String(Math.round(finalWidth)))
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', finish, true)
      window.removeEventListener('blur', finish)
      window.removeEventListener('resize', finish)
      if (frame !== null) window.cancelAnimationFrame(frame)
      frame = null
      host?.removeAttribute('data-resizing')
      if (handle?.hasPointerCapture?.(event.pointerId)) handle.releasePointerCapture(event.pointerId)
      cleanupRef.current = null
    }
    const finish = (end?: Event) => {
      if (end?.type.startsWith('pointer') && 'pointerId' in end && end.pointerId !== event.pointerId) return
      if (moved && open) applyWidth()
      cleanup()
      if (moved && open) setWidth(finalWidth)
      setResizing(false)
    }
    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return
      const distance = (next.clientX - event.clientX) * direction
      if (!open) {
        if (distance < PANEL_DRAG_THRESHOLD) return
        finalWidth = min
        applyWidth()
        cleanup()
        setResizing(false)
        setWidth(min)
        onExpand()
        return
      }
      moved = moved || distance !== 0
      const requested = startingWidth + distance
      finalWidth = Math.max(min, Math.min(maximum, requested))
      if (requested <= min - PANEL_DRAG_THRESHOLD) {
        applyWidth()
        // Commit the last unanimated drag frame before enabling the closing transition.
        host?.getBoundingClientRect()
        cleanup()
        host?.getBoundingClientRect()
        setResizing(false)
        setWidth(finalWidth)
        onCollapse()
        return
      }
      if (frame !== null) return
      frame = window.requestAnimationFrame(() => { frame = null; applyWidth() })
    }
    cleanupRef.current = cleanup
    if (open) host?.setAttribute('data-resizing', 'true')
    setResizing(true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', finish, true)
    window.addEventListener('blur', finish)
    window.addEventListener('resize', finish)
  }
  return { isResizing, startResizing }
}
