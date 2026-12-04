import { useEffect, useEffectEvent, useState, type FocusEvent, type PointerEvent } from 'react'

export function useTooltipTrigger<Element extends HTMLElement>() {
  const [hovered, setHovered] = useState<Element | null>(null)
  const [hoverReady, setHoverReady] = useState(false)
  const [focused, setFocused] = useState<Element | null>(null)
  const handleEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') dismiss()
  })

  useEffect(() => {
    if (!hovered) return
    const timer = window.setTimeout(() => setHoverReady(true), 400)
    return () => window.clearTimeout(timer)
  }, [hovered])

  useEffect(() => {
    if (!focused && !hovered) return
    window.addEventListener('keydown', handleEscape, true)
    return () => window.removeEventListener('keydown', handleEscape, true)
  }, [focused, hovered])

  function clearHover() {
    setHovered(null)
    setHoverReady(false)
  }

  function dismiss() {
    clearHover()
    setFocused(null)
  }

  return {
    anchor: focused ?? (hoverReady ? hovered : null),
    dismiss,
    triggerProps: {
      onPointerEnter(event: PointerEvent<Element>) {
        if (event.pointerType !== 'touch' && event.buttons === 0) setHovered(event.currentTarget)
      },
      onPointerLeave: clearHover,
      onPointerCancel: clearHover,
      onFocus(event: FocusEvent<Element>) {
        if (event.currentTarget.matches(':focus-visible')) setFocused(event.currentTarget)
      },
      onBlur: () => setFocused(null),
    },
  }
}
