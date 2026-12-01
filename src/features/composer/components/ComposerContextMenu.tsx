import { FilePlus2, FileSpreadsheet, Sparkle } from 'lucide-react'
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
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest' })
  }, [index])

  return (
    <div className="composer-context-menu" id={id} role="listbox" aria-label="Add files and more">
      {options.length === 0 && <p className="composer-context-empty" role="status">No matching options.</p>}
      {options.map((option, row) => {
        const Icon = option.kind === 'file' ? FilePlus2 : option.kind === 'resource' ? FileSpreadsheet : Sparkle
        return (
          <div key={option.kind === 'resource' ? option.id : option.label} ref={row === index ? active : undefined} id={`${id}-${row}`}
            role="option" aria-selected={row === index} className="composer-context-option"
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={() => onHighlight(row)}
            onClick={() => onSelect(option)}>
            <Icon size={16} strokeWidth={1.65} aria-hidden="true" />
            <span>{option.label}{option.kind === 'resource' && <small>{option.detail}</small>}</span>
          </div>
        )
      })}
    </div>
  )
}
