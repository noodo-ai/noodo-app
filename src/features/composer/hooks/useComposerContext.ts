import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { MAX_PROMPT_LENGTH } from '../../assistant/types'
import { contextOptions, getMention, readTextFiles, type ContextOption, type TextRange } from '../context'

interface MenuState extends TextRange {
  query: string
}

export function useComposerContext(
  inputRef: RefObject<HTMLTextAreaElement | null>,
  value: string,
  onChange: (value: string) => void,
  disabled: boolean,
  pickFiles: () => void,
) {
  const menuId = useId()
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [index, setIndex] = useState(0)
  const [fileStatus, setFileStatus] = useState('')
  const [reading, setReading] = useState(false)
  const pendingFiles = useRef<{ input: HTMLTextAreaElement; target: TextRange; value: string } | null>(null)
  const caretRef = useRef<number | null>(null)
  const open = !!menu && !disabled && !reading
  const options = contextOptions.filter(option => option.label.toLowerCase().includes(menu?.query.toLowerCase() ?? ''))
  const close = () => setMenu(null)

  useLayoutEffect(() => {
    if (caretRef.current === null) return
    inputRef.current?.setSelectionRange(caretRef.current, caretRef.current)
    caretRef.current = null
  }, [inputRef, value])

  const change = (next: string, caret: number) => {
    setMenu(getMention(next, caret))
    setIndex(0)
    if (fileStatus) setFileStatus('')
    onChange(next)
  }
  const toggle = () => {
    const input = inputRef.current
    if (!input) return
    setMenu(open ? null : { start: input.selectionStart, end: input.selectionEnd, query: '' })
    setIndex(0)
    setFileStatus('')
    input.focus()
  }
  const insert = (input: HTMLTextAreaElement, target: TextRange, content: string, files = false) => {
    const before = input.value.slice(0, target.start)
    const after = input.value.slice(target.end)
    const separator = files ? '\n\n' : ' '
    const prefix = before && (files || !/\s$/u.test(before)) ? separator : ''
    const suffix = after && (files || !/^\s/u.test(after)) ? separator : ''
    const next = before + prefix + content + suffix + after
    if (next.length > MAX_PROMPT_LENGTH) {
      setFileStatus('This exceeds the message length limit.')
      return
    }
    const caret = before.length + prefix.length + content.length + suffix.length
    if (next === input.value) input.setSelectionRange(caret, caret)
    else caretRef.current = caret
    input.focus()
    onChange(next)
  }
  const select = (option: ContextOption) => {
    const input = inputRef.current
    if (!menu || !input) return
    close()
    if (option.kind === 'file') {
      pendingFiles.current = { input, target: menu, value: input.value }
      pickFiles()
    } else {
      insert(input, menu, option.label)
    }
  }
  const addFiles = async (files: File[]) => {
    const pending = pendingFiles.current
    pendingFiles.current = null
    if (!files.length || !pending) return
    setReading(true)
    try {
      const text = await readTextFiles(files)
      if (!pending.input.isConnected) return
      if (pending.input.value !== pending.value) {
        setFileStatus('The draft changed. Choose the files again.')
        return
      }
      insert(pending.input, pending.target, text, true)
    } catch (error) {
      if (pending.input.isConnected) {
        setFileStatus(error instanceof TypeError ? 'Choose UTF-8 text files.' : error instanceof Error ? error.message : 'The files could not be read.')
      }
    } finally {
      setReading(false)
    }
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || event.nativeEvent.isComposing) return
    if (event.key === 'Tab' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      close()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return
      event.preventDefault()
      const direction = event.key === 'ArrowDown' ? 1 : -1
      setIndex(current => (current + direction + options.length) % options.length)
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (options[index]) select(options[index])
    }
  }

  return { menuId, open, options, index, setIndex, reading, fileStatus, change, toggle, close, select, addFiles, onKeyDown }
}
