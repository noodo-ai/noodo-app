import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { readCsv } from '../../resources/csv'
import type { CsvResource } from '../../resources/types'
import { MAX_PROMPT_LENGTH } from '../../assistant/types'
import { contextOptions, getMention, readTextFiles, type ContextOption, type TextRange } from '../context'

type MenuState = TextRange & { query: string } & (
  { kind: 'mention' } | { kind: 'search'; draft: string }
)

interface FileTarget {
  input: HTMLTextAreaElement
  target: TextRange
  value: string
  replaceMention: boolean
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
  const selectionRef = useRef<TextRange | null>(null)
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
    selectionRef.current = null
  }, [draftKey])
  const activeMenu = disabled || reading || (menu?.kind === 'search' && menu.draft !== value) ? null : menu
  const searching = activeMenu?.kind === 'search'
  const open = !!activeMenu
  const inputValue = searching ? activeMenu.query : value
  const query = activeMenu?.query.trim().toLowerCase() ?? ''
  const [addFile, ...prompts] = contextOptions
  const options = [addFile, ...resourceOptions, ...prompts]
    .filter(option => option.label.toLowerCase().includes(query))
  const highlighted = Math.min(index, Math.max(0, options.length - 1))
  const close = () => {
    if (searching) selectionRef.current = activeMenu
    setMenu(null)
  }

  useLayoutEffect(() => {
    if (!selectionRef.current) return
    inputRef.current?.setSelectionRange(selectionRef.current.start, selectionRef.current.end)
    selectionRef.current = null
  }, [inputRef, value, searching])

  const change = (next: string, caret: number) => {
    setIndex(0)
    if (fileStatus) setFileStatus('')
    if (searching) {
      setMenu({ ...activeMenu, query: next })
      return
    }
    const mention = disabled ? null : getMention(next, caret)
    setMenu(mention && { ...mention, kind: 'mention' })
    onChange(next)
  }
  const toggle = () => {
    const input = inputRef.current
    if (!input) return
    if (open) close()
    else setMenu({
      start: input.selectionStart, end: input.selectionEnd, query: '',
      kind: 'search', draft: value,
    })
    setIndex(0)
    setFileStatus('')
    input.focus()
  }
  const insert = (input: HTMLTextAreaElement, draft: string, target: TextRange, content: string, files = false, beforeInsert?: () => void) => {
    const before = draft.slice(0, target.start)
    const after = draft.slice(target.end)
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
    if (!searching && next === input.value) input.setSelectionRange(caret, caret)
    else selectionRef.current = { start: caret, end: caret }
    input.focus()
    onChange(next)
  }
  const select = (option: ContextOption) => {
    const input = inputRef.current
    if (!activeMenu || !input) return
    close()
    if (option.kind === 'file') {
      pendingFiles.current = { input, target: activeMenu, value, replaceMention: activeMenu.kind === 'mention' }
      pickFiles()
    } else if (option.kind === 'resource') {
      try {
        onReference?.(option.id)
        if (activeMenu.kind === 'mention') removeMention(input, activeMenu)
        else input.focus()
      } catch (error) {
        setFileStatus(error instanceof Error ? error.message : 'The resource could not be referenced.')
      }
    } else {
      insert(input, value, activeMenu, option.prompt)
    }
  }
  const removeMention = (input: HTMLTextAreaElement, range: TextRange) => {
    const next = input.value.slice(0, range.start) + input.value.slice(range.end)
    selectionRef.current = { start: range.start, end: range.start }
    input.focus()
    onChange(next)
  }
  const addFiles = async (files: File[], dropped = false) => {
    const input = inputRef.current
    const pending = dropped && input ? {
      input, value, replaceMention: false,
      target: searching ? activeMenu : { start: input.selectionStart, end: input.selectionEnd },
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
      if (text) insert(pending.input, pending.value, pending.target, text, true, attach)
      else {
        attach()
        if (pending.replaceMention) removeMention(pending.input, pending.target)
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
    if (event.key === 'Tab' || (!searching && (event.key === 'ArrowLeft' || event.key === 'ArrowRight'))) {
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
      setIndex((highlighted + direction + options.length) % options.length)
    } else if (event.key === 'Enter' && (searching || !event.shiftKey)) {
      event.preventDefault()
      if (!event.shiftKey && options[highlighted]) select(options[highlighted])
    }
  }

  return {
    menuId, open, searching, inputValue, options, index: highlighted, setIndex,
    reading, fileStatus, change, toggle, close, select, addFiles, onKeyDown,
  }
}
