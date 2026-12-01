import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { readCsv } from '../../resources/csv'
import type { CsvResource } from '../../resources/types'
import { MAX_PROMPT_LENGTH } from '../../assistant/types'
import { contextOptions, getMention, readTextFiles, type ContextOption, type TextRange } from '../context'

interface MenuState extends TextRange {
  query: string
}

interface FileTarget {
  input: HTMLTextAreaElement
  target: TextRange
  value: string
}

export function useComposerContext(
  inputRef: RefObject<HTMLTextAreaElement | null>,
  value: string,
  onChange: (value: string) => void,
  disabled: boolean,
  pickFiles: () => void,
  resourceOptions: ContextOption[] = [],
  onAddFiles?: (files: CsvResource[]) => void,
  onReference?: (id: string) => void,
  draftKey?: string | null,
) {
  const menuId = useId()
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [index, setIndex] = useState(0)
  const [fileStatus, setFileStatus] = useState('')
  const [reading, setReading] = useState(false)
  const pendingFiles = useRef<FileTarget | null>(null)
  const activeRead = useRef<FileTarget | null>(null)
  const caretRef = useRef<number | null>(null)
  const addFilesToDraft = useRef(onAddFiles)
  useLayoutEffect(() => {
    addFilesToDraft.current = onAddFiles
  }, [onAddFiles])
  const [previousDraftKey, setPreviousDraftKey] = useState(draftKey)
  if (previousDraftKey !== draftKey) {
    setPreviousDraftKey(draftKey)
    setMenu(null)
    setIndex(0)
    setFileStatus('')
    setReading(false)
  }
  useLayoutEffect(() => () => {
    // The textarea outlives its draft, so invalidate any outstanding file read on navigation.
    pendingFiles.current = null
    activeRead.current = null
    caretRef.current = null
  }, [draftKey])
  const open = !!menu && !disabled && !reading
  const query = menu?.query.trim().toLowerCase() ?? ''
  const options = [contextOptions[0], ...resourceOptions, ...contextOptions.slice(1)]
    .filter(option => option.label.toLowerCase().includes(query))
  const close = () => setMenu(null)

  useLayoutEffect(() => {
    if (caretRef.current === null) return
    inputRef.current?.setSelectionRange(caretRef.current, caretRef.current)
    caretRef.current = null
  }, [inputRef, value])

  const change = (next: string, caret: number) => {
    setMenu(disabled ? null : getMention(next, caret))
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
  const insert = (input: HTMLTextAreaElement, target: TextRange, content: string, files = false, beforeInsert?: () => void) => {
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
    beforeInsert?.()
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
    } else if (option.kind === 'resource') {
      try {
        onReference?.(option.id)
        if (input.value[menu.start] === '@') removeMention(input, menu)
        else input.focus()
      } catch (error) {
        setFileStatus(error instanceof Error ? error.message : 'The resource could not be referenced.')
      }
    } else {
      insert(input, menu, option.prompt)
    }
  }
  const removeMention = (input: HTMLTextAreaElement, range: TextRange) => {
    const next = input.value.slice(0, range.start) + input.value.slice(range.end)
    caretRef.current = range.start
    input.focus()
    onChange(next)
  }
  const addFiles = async (files: File[], dropped = false) => {
    const input = inputRef.current
    const pending = dropped && input ? {
      input, value: input.value, target: { start: input.selectionStart, end: input.selectionEnd },
    } : pendingFiles.current
    pendingFiles.current = null
    if (!files.length || !pending || disabled || activeRead.current) return
    activeRead.current = pending
    close()
    setFileStatus('')
    setReading(true)
    try {
      const isCsv = (file: File) => !!onAddFiles && (/\.csv$/iu.test(file.name) || file.type === 'text/csv')
      const [text, csv] = await Promise.all([
        readTextFiles(files.filter(file => !isCsv(file))),
        Promise.all(files.filter(isCsv).map(readCsv)),
      ])
      if (activeRead.current !== pending) return
      if (pending.input.value !== pending.value) {
        setFileStatus('The draft changed. Choose the files again.')
        return
      }
      const attach = () => { if (csv.length) addFilesToDraft.current?.(csv) }
      if (text) insert(pending.input, pending.target, text, true, attach)
      else {
        attach()
        if (!dropped && pending.input.value[pending.target.start] === '@') removeMention(pending.input, pending.target)
        else pending.input.focus()
      }
    } catch (error) {
      if (activeRead.current === pending) {
        setFileStatus(error instanceof TypeError ? 'Choose UTF-8 text files.' : error instanceof Error ? error.message : 'The files could not be read.')
      }
    } finally {
      if (activeRead.current === pending) {
        activeRead.current = null
        setReading(false)
      }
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
