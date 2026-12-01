import { Check, ChevronDown, ChevronUp, ListFilter } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

export function ResourceChoiceMenu<Value extends string>({ value, options, label, onChange, column = false }: {
  value: Value
  options: readonly { value: Value; label: string }[]
  label: string
  onChange: (value: Value) => void
  column?: boolean
}) {
  const [open, setOpen] = useState(false)
  const group = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const selected = options.find(option => option.value === value)

  useLayoutEffect(() => {
    const popup = menu.current
    const button = trigger.current
    if (!open || !popup || !button) return
    if (column) {
      popup.showPopover?.()
      const anchor = button.getBoundingClientRect()
      const dialog = button.closest('dialog')?.getBoundingClientRect()
      const viewport = document.documentElement
      const right = Math.min(dialog?.right ?? viewport.clientWidth, viewport.clientWidth)
      const bottom = Math.min(dialog?.bottom ?? viewport.clientHeight, viewport.clientHeight)
      const left = Math.max(dialog?.left ?? 0, 0)
      const top = Math.max(dialog?.top ?? 0, 0)
      popup.style.left = `${Math.max(left + 8, Math.min(anchor.left, right - popup.offsetWidth - 8))}px`
      popup.style.top = `${anchor.bottom + popup.offsetHeight + 5 <= bottom - 8
        ? anchor.bottom + 5 : Math.max(top + 8, anchor.top - popup.offsetHeight - 5)}px`
    }
    popup.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
  }, [column, open])

  useEffect(() => {
    if (!open) return
    const dismiss = (event: MouseEvent) => {
      if (event.target instanceof Node && !group.current?.contains(event.target)) setOpen(false)
    }
    const dismissOnMove = () => {
      if (menu.current?.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true })
      setOpen(false)
    }
    document.addEventListener('click', dismiss)
    if (column) {
      window.addEventListener('scroll', dismissOnMove, true)
      window.addEventListener('resize', dismissOnMove)
    }
    return () => {
      document.removeEventListener('click', dismiss)
      window.removeEventListener('scroll', dismissOnMove, true)
      window.removeEventListener('resize', dismissOnMove)
    }
  }, [column, open])

  const close = () => {
    trigger.current?.focus({ preventScroll: true })
    setOpen(false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setOpen(true)
      }
      return
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
      }
      close()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])
    const index = items.findIndex(item => item === event.target)
    if (index < 0) return
    event.preventDefault()
    let next = 0
    if (event.key === 'End') next = items.length - 1
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % items.length
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index + items.length - 1) % items.length
    items[next]?.focus({ preventScroll: true })
  }

  const Chevron = column ? ChevronDown : ChevronUp
  return (
    <div className={column ? 'resource-column-filter' : 'resource-type-filter'} ref={group} onKeyDown={onKeyDown}>
      <button type="button" className="resource-type-trigger" ref={trigger}
        aria-label={`${label}, ${selected?.label}`} aria-haspopup="menu" aria-expanded={open}
        aria-controls={open ? menuId : undefined} onClick={() => setOpen(current => !current)}>
        {!column && <ListFilter size={14} strokeWidth={1.65} aria-hidden="true" />}
        <span>{selected?.label}</span>
        <Chevron className="resource-type-chevron" size={14} strokeWidth={1.65} aria-hidden="true" />
      </button>
      {open && <div className={`resource-type-menu ${column ? 'resource-column-menu' : 'resource-library-type-menu'}`}
        ref={menu} id={menuId} role="menu" aria-label={column ? label : 'Resource type'}
        aria-orientation={column ? 'vertical' : 'horizontal'} popover={column ? 'manual' : undefined}>
        {options.map(option => (
          <button key={option.value} type="button" role="menuitemradio" aria-checked={value === option.value} tabIndex={-1}
            onClick={() => {
              onChange(option.value)
              close()
            }}>
            {option.label}
            {value === option.value && <Check size={14} strokeWidth={1.65} aria-hidden="true" />}
          </button>
        ))}
      </div>}
    </div>
  )
}
