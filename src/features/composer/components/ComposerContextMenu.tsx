import { FilePlus2, FileSpreadsheet } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ContextOption } from '../context'

interface ComposerContextMenuProps {
  id: string
  options: ContextOption[]
  index: number
  onHighlight: (index: number) => void
  onSelect: (option: ContextOption) => void
}

export function ComposerContextMenu({ id, options, index, onHighlight, onSelect }: ComposerContextMenuProps) {
  const active = useRef<HTMLDivElement>(null)
  const highlighted = options[index]
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest' })
  }, [highlighted])

  const firstPromptIndex = options.findIndex(option => option.kind === 'prompt')
  const addCount = firstPromptIndex === -1 ? options.length : firstPromptIndex
  const groups = [
    { label: 'Add', options: options.slice(0, addCount), start: 0 },
    { label: 'Quick start', options: options.slice(addCount), start: addCount },
  ]

  return (
    <div className="composer-context-menu" id={id} role="listbox" aria-label="Add files and more">
      {options.length === 0 && <p className="composer-context-empty" role="status">No results</p>}
      {groups.map(group => group.options.length > 0 && (
        <div className="composer-context-group" key={group.label} role="group" aria-label={group.label}>
          <div className="composer-context-heading" aria-hidden="true">{group.label}</div>
          {group.options.map((option, offset) => {
            const row = group.start + offset
            const Icon = option.kind === 'prompt' ? null : option.kind === 'file' ? FilePlus2 : FileSpreadsheet
            return (
              <div key={option.kind === 'resource' ? `resource-${option.id}` : option.label}
                ref={row === index ? active : undefined} id={`${id}-${row}`}
                role="option" aria-selected={row === index} className="composer-context-option"
                onPointerDown={event => event.preventDefault()}
                onPointerMove={event => { if (event.pointerType === 'mouse') onHighlight(row) }}
                onClick={() => onSelect(option)}>
                {Icon && <Icon size={15} strokeWidth={1.65} aria-hidden="true" />}
                <span className="composer-context-option-text">
                  <span>{option.label}</span>
                  {option.kind === 'resource' && <small>{option.detail}</small>}
                </span>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
