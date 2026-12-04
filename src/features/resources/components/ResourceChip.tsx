import { IconButton } from '../../../shared/components/IconButton'
import { FileSpreadsheet, X } from 'lucide-react'
import type { Resource } from '../types'

export function ResourceChip({ resource, onPreview, onRemove, removeDisabled }: {
  resource: Pick<Resource, 'id' | 'name'>
  onPreview?: (id: string) => void
  onRemove?: (id: string) => void
  removeDisabled?: boolean
}) {
  return (
    <div className="resource-chip">
      <button type="button" onClick={() => onPreview?.(resource.id)} title={resource.name}>
        <FileSpreadsheet size={13} aria-hidden="true" /><span>{resource.name}</span>
      </button>
      {onRemove && (
        <IconButton type="button" disabled={removeDisabled} label={`Remove ${resource.name}`} onClick={() => onRemove(resource.id)}>
          <X size={13} aria-hidden="true" />
        </IconButton>
      )}
    </div>
  )
}
