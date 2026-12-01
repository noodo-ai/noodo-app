import { useLayoutEffect, type RefObject } from 'react'
import { updateScrollFade } from '../../../shared/scrollFade'

export function useAutosizeTextarea(
  inputRef: RefObject<HTMLTextAreaElement | null>,
  value: string,
) {
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    const nativeSizing = globalThis.CSS?.supports?.('field-sizing', 'content')

    const updateScrollState = () => {
      const overflowing = input.scrollHeight - input.clientHeight > 1
      input.style.overflowY = overflowing ? 'auto' : 'hidden'
      updateScrollFade(input)
    }
    const resize = () => {
      if (!nativeSizing) {
        input.style.overflowY = 'hidden'
        input.style.height = '0px'
        // scrollHeight rounds to whole pixels; leave room for fractional line heights.
        input.style.height = `${input.scrollHeight + 1}px`
      }
      updateScrollState()
    }
    resize()
    input.addEventListener('scroll', updateScrollState)

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', resize)
      return () => {
        window.removeEventListener('resize', resize)
        input.removeEventListener('scroll', updateScrollState)
      }
    }

    let width = input.getBoundingClientRect().width
    let frame = 0
    const observer = new ResizeObserver(() => {
      const nextWidth = input.getBoundingClientRect().width
      if (nativeSizing || nextWidth === width) {
        updateScrollState()
        return
      }
      width = nextWidth
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(resize)
    })
    observer.observe(input)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      input.removeEventListener('scroll', updateScrollState)
    }
  }, [inputRef, value])
}
