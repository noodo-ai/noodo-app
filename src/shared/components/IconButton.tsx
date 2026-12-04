import type { ComponentPropsWithoutRef } from 'react'
import { useTooltipTrigger } from '../hooks/useTooltipTrigger'
import { Tooltip, type TooltipSide } from './Tooltip'

interface IconButtonProps extends Omit<ComponentPropsWithoutRef<'button'>, 'aria-label' | 'title' | keyof ReturnType<typeof useTooltipTrigger>['triggerProps']> {
  label: string
  tooltip?: string
  tooltipSide?: TooltipSide
}

export function IconButton({ label, tooltip = label, tooltipSide = 'top', type = 'button', children, ...props }: IconButtonProps) {
  const { anchor, triggerProps } = useTooltipTrigger<HTMLButtonElement>()
  const popupOpen = props['aria-haspopup'] && props['aria-expanded'] === true

  return (
    <>
      <button {...props} {...triggerProps} type={type} aria-label={label}>{children}</button>
      {anchor && !popupOpen && <Tooltip anchor={anchor} text={tooltip} side={tooltipSide} />}
    </>
  )
}
