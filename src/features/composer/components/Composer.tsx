import { IconButton } from '../../../shared/components/IconButton'
import { ArrowUp, Plus, Square } from 'lucide-react'
import { useRef, type FormEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useComposerShortcut } from '../hooks/useComposerShortcut'
import { useAutosizeTextarea } from '../hooks/useAutosizeTextarea'
import { useComposerContext } from '../hooks/useComposerContext'
import { useFileDrop } from '../hooks/useFileDrop'
import { ComposerContextMenu } from './ComposerContextMenu'
import { MAX_PROMPT_LENGTH } from '../../assistant/types'
import { ResourceChip } from '../../resources/components/ResourceChip'
import type { ContextOption } from '../context'
import type { CsvResource } from '../../resources/types'

export interface ComposerProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  draftKey?: string | null
  disabled?: boolean
  submitDisabled?: boolean
  busy?: boolean
  onCancel?: () => void
  textareaRef?: RefObject<HTMLTextAreaElement | null>
  messagesRef?: RefObject<HTMLDivElement | null>
  dropSurfaceRef?: RefObject<HTMLElement | null>
  dropEnabled?: boolean
  resourceOptions?: ContextOption[]
  references?: { id: string; name: string }[]
  onAddFiles?: (files: CsvResource[]) => void
  onReference?: (id: string) => void
  onRemoveReference?: (id: string) => void
  onPreviewReference?: (id: string) => void
}

export function Composer({
  value,
  onChange,
  onSubmit,
  draftKey,
  disabled = false,
  submitDisabled = false,
  busy = false,
  onCancel,
  textareaRef,
  messagesRef,
  dropSurfaceRef,
  dropEnabled = true,
  resourceOptions,
  references = [],
  onAddFiles,
  onReference,
  onRemoveReference,
  onPreviewReference,
}: ComposerProps) {
  const localInputRef = useRef<HTMLTextAreaElement>(null)
  const inputRef = textareaRef ?? localInputRef
  const fileRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const context = useComposerContext(inputRef, value, onChange, disabled || busy, () => fileRef.current?.click(),
    resourceOptions, onAddFiles, onReference, draftKey)
  const activeDropSurface = useFileDrop(dropSurfaceRef ?? formRef,
    dropEnabled && !disabled && !busy && !context.reading, files => void context.addFiles(files, true))
  const canSend = !!value.trim() && value.length <= MAX_PROMPT_LENGTH && !disabled && !submitDisabled && !busy
    && !context.reading && !context.searching
  useComposerShortcut(inputRef, context.inputValue, (next) => context.change(next, next.length), messagesRef)
  useAutosizeTextarea(inputRef, context.inputValue)
  const searchLabel = 'Search files and quick starts'
  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (canSend) {
      context.close()
      onSubmit()
    }
  }

  return (
    <form
      ref={formRef}
      className="composer"
      onSubmit={submit}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) context.close()
      }}
      aria-label="Chat composer"
    >
      {!!references.length && <div className="composer-references" aria-label="Attached resources">
        {references.map(resource => <ResourceChip key={resource.id} resource={resource} onPreview={onPreviewReference}
          onRemove={onRemoveReference} removeDisabled={busy} />)}
      </div>}
      <textarea
        ref={inputRef}
        value={context.inputValue}
        onChange={(event) => context.change(event.target.value, event.target.selectionStart)}
        onClick={() => { if (!context.searching) context.close() }}
        onKeyDown={(event) => {
          context.onKeyDown(event)
          if (event.defaultPrevented || event.nativeEvent.isComposing) return
          if (event.key === 'Enter' && !event.shiftKey) submit(event)
        }}
        placeholder={context.searching ? `${searchLabel}…` : 'Ask anything…'}
        rows={2}
        maxLength={MAX_PROMPT_LENGTH}
        aria-label={context.searching ? searchLabel : 'Task input'}
        aria-autocomplete="list"
        aria-controls={context.open ? context.menuId : undefined}
        aria-activedescendant={context.open && context.options.length ? `${context.menuId}-${context.index}` : undefined}
        disabled={disabled}
      />
      {(context.reading || context.fileStatus) && (
        <p className="composer-context-status" role="status">{context.reading ? 'Reading files…' : context.fileStatus}</p>
      )}
      <div className="composer-actions">
        <IconButton type="button" className="composer-tool" label="Add files and more"
          aria-pressed={context.searching} aria-haspopup="listbox" aria-expanded={context.open}
          aria-controls={context.open ? context.menuId : undefined} disabled={disabled || busy || context.reading}
          onMouseDown={event => event.preventDefault()} onClick={context.toggle}>
          <Plus size={15} strokeWidth={1.7} aria-hidden="true" />
        </IconButton>
        {busy ? (
          <IconButton type="button" className="send-button" onClick={event => {
            // Stopping can restore the submit button before the click's default action runs.
            event.preventDefault()
            onCancel?.()
          }} label="Stop response">
            <Square size={14} fill="currentColor" stroke="none" aria-hidden="true" />
          </IconButton>
        ) : (
          <IconButton className="send-button" disabled={!canSend} label="Send task" type="submit">
            <ArrowUp size={16} strokeWidth={2} aria-hidden="true" />
          </IconButton>
        )}
      </div>
      <input ref={fileRef} type="file" accept=".txt,.md,.csv,.tsv,.json,.xml,.yaml,.yml,.log,text/plain"
        hidden multiple onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          void context.addFiles(files)
        }} />
      {context.open && <ComposerContextMenu id={context.menuId} options={context.options} index={context.index}
        onHighlight={context.setIndex} onSelect={context.select} />}
      {activeDropSurface && createPortal(
        <div className="chat-file-drop-overlay" role="status">Drop files to attach</div>, activeDropSurface,
      )}
    </form>
  )
}
