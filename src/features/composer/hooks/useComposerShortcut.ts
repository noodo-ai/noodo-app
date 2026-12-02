import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react'

export function useComposerShortcut(
  inputRef: RefObject<HTMLTextAreaElement | null>,
  value: string,
  onChange: (value: string) => void,
  messagesRef?: RefObject<HTMLDivElement | null>,
) {
  const pendingCaret = useRef(false)
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!pendingCaret.current || !input) return
    pendingCaret.current = false
    input.setSelectionRange(input.value.length, input.value.length)
  }, [inputRef, value])
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const input = inputRef.current
    if (!input || input.disabled || input.readOnly || input.closest('[inert], [hidden], [aria-hidden="true"]')) return
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      input.focus()
      return
    }
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing || document.visibilityState === 'hidden' || !document.hasFocus()) return
    const focused = document.activeElement
    if (focused && focused !== document.body && focused !== document.documentElement && focused !== messagesRef?.current) return
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed) return
    // Focus before the IME/dead-key sequence begins; let the browser insert composed text.
    if (event.key === 'Process' || event.key === 'Dead' || event.keyCode === 229) {
      input.focus()
      input.setSelectionRange(input.value.length, input.value.length)
      return
    }
    if (Array.from(event.key).length !== 1 || (input.maxLength >= 0 && value.length + event.key.length > input.maxLength)) return
    event.preventDefault()
    pendingCaret.current = true
    input.focus()
    onChange(value + event.key)
  })
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
