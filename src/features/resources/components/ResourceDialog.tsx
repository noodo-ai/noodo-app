import { IconButton } from '../../../shared/components/IconButton'
import { useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { createEvaluator } from '../evaluate'
import type { Board, Resource } from '../types'
import { ResourcePreview, type ResourcePreviewActions } from './ResourcePreview'

export function ResourceDialog({ board, resource, evaluator, actions, onClose }: {
  board: Board
  resource: Resource
  evaluator: ReturnType<typeof createEvaluator>
  actions: ResourcePreviewActions
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal?.()
    return () => dialog?.close?.()
  }, [])
  return (
    <dialog className="resource-dialog" ref={ref} aria-label={`${resource.name} preview`}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.currentTarget === event.target) onClose() }}>
      <div className="resource-dialog-content">
        <div className="resource-dialog-top">
          <IconButton type="button" className="frame-icon-button" onClick={onClose} label="Close preview" autoFocus>
            <X size={18} strokeWidth={1.65} aria-hidden="true" />
          </IconButton>
        </div>
        <ResourcePreview key={resource.id} board={board} resource={resource} evaluator={evaluator} actions={actions} expanded />
      </div>
    </dialog>
  )
}
