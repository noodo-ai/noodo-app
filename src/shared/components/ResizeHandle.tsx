import type { KeyboardEvent } from 'react'
import type { ResizePointer } from '../hooks/useCollapsibleResize'
import { useTooltipTrigger } from '../hooks/useTooltipTrigger'
import { Tooltip } from './Tooltip'

export interface ResizeHandleProps {
  className: string
  label: string
  value: number
  min: number
  max?: number
  active: boolean
  widerKey: 'ArrowLeft' | 'ArrowRight'
  narrowerKey: 'ArrowLeft' | 'ArrowRight'
  onStart: (event: ResizePointer) => void
  onResizeByKeyboard: (direction: 'wider' | 'narrower') => void
  onExpand?: () => void
}

export function ResizeHandle({ className, label, value, min, max, active, widerKey, narrowerKey, onStart, onResizeByKeyboard, onExpand }: ResizeHandleProps) {
  const { anchor, dismiss, triggerProps } = useTooltipTrigger<HTMLDivElement>()
  const tooltip = onExpand ? 'Drag or double-click to expand' : 'Drag to resize'
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== widerKey && event.key !== narrowerKey) return
    event.preventDefault()
    onResizeByKeyboard(event.key === widerKey ? 'wider' : 'narrower')
  }

  return (
    <>
      <div
        {...triggerProps}
        className={`resize-handle ${className} ${active ? 'active' : ''}`}
        role="separator"
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        aria-valuetext={value === 0 ? 'Collapsed' : undefined}
        tabIndex={0}
        aria-description={onExpand ? 'Use the arrow keys, drag, or double-click to expand' : 'Drag or use the arrow keys to resize'}
        onDoubleClick={onExpand}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.preventDefault()
          dismiss()
          event.currentTarget.setPointerCapture?.(event.pointerId)
          onStart(event)
        }}
        onKeyDown={handleKeyDown}
      >
        <span />
      </div>
      {anchor && !active && <Tooltip anchor={anchor} text={tooltip} side="right" />}
    </>
  )
}
