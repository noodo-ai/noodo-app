import { ArrowUp, Plus, Square } from 'lucide-react'
import { useRef, type FormEvent, type RefObject } from 'react'
import { useComposerShortcut } from '../hooks/useComposerShortcut'
import { useAutosizeTextarea } from '../hooks/useAutosizeTextarea'
import { useComposerContext } from '../hooks/useComposerContext'
import { ComposerContextMenu } from './ComposerContextMenu'
import { MAX_PROMPT_LENGTH } from '../../assistant/types'

export interface ComposerProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  compact?: boolean
  disabled?: boolean
  busy?: boolean
  onCancel?: () => void
  textareaRef?: RefObject<HTMLTextAreaElement | null>
}

export function Composer({
  value,
  onChange,
  onSubmit,
  compact = false,
  disabled = false,
  busy = false,
  onCancel,
  textareaRef,
}: ComposerProps) {
  const localInputRef = useRef<HTMLTextAreaElement>(null)
  const inputRef = textareaRef ?? localInputRef
  const fileRef = useRef<HTMLInputElement>(null)
  const context = useComposerContext(inputRef, value, onChange, disabled || busy, () => fileRef.current?.click())
  const canSend = !!value.trim() && value.length <= MAX_PROMPT_LENGTH && !disabled && !busy && !context.reading
  useComposerShortcut(inputRef, value, (next) => context.change(next, next.length))
  useAutosizeTextarea(inputRef, value, compact)
  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (canSend) {
      context.close()
      onSubmit()
    }
  }

  return (
    <form
      className={`composer ${compact ? 'compact' : ''}`}
      onSubmit={submit}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) context.close()
      }}
      aria-label="Chat composer"
    >
      <textarea
        ref={inputRef}
        value={value}
        onChange={(event) => context.change(event.target.value, event.target.selectionStart)}
        onClick={context.close}
        onKeyDown={(event) => {
          context.onKeyDown(event)
          if (event.defaultPrevented || event.nativeEvent.isComposing) return
          if (event.key === 'Enter' && !event.shiftKey) submit(event)
        }}
        placeholder="Ask anything…"
        rows={2}
        maxLength={MAX_PROMPT_LENGTH}
        aria-label="Task input"
        aria-autocomplete="list"
        aria-controls={context.open ? context.menuId : undefined}
        aria-activedescendant={context.open && context.options.length ? `${context.menuId}-${context.index}` : undefined}
        disabled={disabled || busy}
      />
      {(context.reading || context.fileStatus) && (
        <p className="composer-context-status" role="status">{context.reading ? 'Reading files…' : context.fileStatus}</p>
      )}
      <div className="composer-actions">
        <button type="button" className="composer-tool" aria-label="Add files and more" title="Add files and more"
          aria-haspopup="listbox" aria-expanded={context.open} aria-controls={context.open ? context.menuId : undefined}
          disabled={disabled || busy || context.reading} onClick={context.toggle}>
          <Plus size={15} strokeWidth={1.7} aria-hidden="true" />
        </button>
        {busy ? (
          <button type="button" className="send-button" onClick={onCancel} aria-label="Stop response">
            <Square size={13} aria-hidden="true" />
          </button>
        ) : (
          <button className="send-button" disabled={!canSend} aria-label="Send task" type="submit">
            <ArrowUp size={16} strokeWidth={2} aria-hidden="true" />
          </button>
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
    </form>
  )
}
