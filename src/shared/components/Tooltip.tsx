import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

export type TooltipSide = 'top' | 'right' | 'bottom'

export function Tooltip({ anchor, text, side }: { anchor: HTMLElement; text: string; side: TooltipSide }) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const tooltip = ref.current
    if (!tooltip) return
    const gap = 7
    const inset = 6
    const viewport = document.documentElement
    let frame = 0
    let lastPosition = ''
    let wasVisible = tooltip.style.visibility === 'visible'

    const position = () => {
      const rect = anchor.getBoundingClientRect()
      const width = tooltip.offsetWidth
      const height = tooltip.offsetHeight
      const { clientWidth, clientHeight } = viewport
      const visible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0
        && rect.top < clientHeight && rect.left < clientWidth && !anchor.closest('[inert], [hidden], dialog:not([open])')
      if (visible !== wasVisible) {
        tooltip.style.visibility = visible ? 'visible' : 'hidden'
        wasVisible = visible
      }

      const above = rect.top - height - gap
      const below = rect.bottom + gap
      let left = rect.left + (rect.width - width) / 2
      let top = side === 'top' ? above : below
      const rightSide = rect.right + gap
      const leftSide = rect.left - gap - width
      const fitsOnRight = rightSide + width <= clientWidth - inset
      if (side === 'right' && (fitsOnRight || leftSide >= inset)) {
        left = fitsOnRight ? rightSide : leftSide
        top = rect.top + (rect.height - height) / 2
      } else if (top < inset && below + height <= clientHeight - inset) {
        top = below
      } else if (top + height > clientHeight - inset && above >= inset) {
        top = above
      }

      left = Math.max(inset, Math.min(left, clientWidth - width - inset))
      top = Math.max(inset, Math.min(top, clientHeight - height - inset))
      const nextPosition = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
      if (nextPosition !== lastPosition) {
        tooltip.style.transform = nextPosition
        lastPosition = nextPosition
      }
      frame = window.requestAnimationFrame(position)
    }
    position()
    return () => window.cancelAnimationFrame(frame)
  }, [anchor, side, text])

  return createPortal(
    <span ref={ref} className="icon-tooltip" aria-hidden="true">{text}</span>,
    anchor.closest('dialog') ?? document.body,
  )
}
