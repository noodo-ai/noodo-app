import { IconButton } from '../../../shared/components/IconButton'
import { Eye, ListFilter, Trash2, X } from 'lucide-react'
import { useCallback, useId, useRef, useState, type Ref } from 'react'
import { DeleteConfirmationDialog } from '../../../shared/components/DeleteConfirmationDialog'
import { ResourceIcon } from './ResourceResults'
import { ResourceChoiceMenu } from './ResourceChoiceMenu'
import { resourceLabel, type Resource, type SavedResource } from '../types'
import type { LibraryFilters } from '../hooks/useLibraryFilters'

type ResourceFilterKind = Resource['kind'] | 'all'

const filters = [
  { value: 'all', label: 'All types' },
  { value: 'table', label: 'Tables' },
  { value: 'chart', label: 'Charts' },
  { value: 'csv', label: 'Data files' },
] as const satisfies { value: ResourceFilterKind; label: string }[]

export function ResourceLibrary({ inPanel = false, active = true, saved, ready, signedIn, onOpen, onUse, onDelete,
  filters: libraryFilters, filterOpenerRef, onOpenFilters }: {
  inPanel?: boolean
  active?: boolean
  saved: SavedResource[]
  ready: boolean
  signedIn: boolean
  onOpen: (entry: SavedResource) => void
  onUse: (entry: SavedResource) => void
  onDelete: (root: string) => void
  filters?: LibraryFilters
  filterOpenerRef?: Ref<HTMLButtonElement>
  onOpenFilters?: () => void
}) {
  const titleId = useId()
  const Heading = inPanel ? 'h2' : 'h1'
  const ItemHeading = inPanel ? 'h3' : 'h2'
  const heading = useRef<HTMLHeadingElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<ResourceFilterKind>('all')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const deleteTarget = active && ready ? saved.find(entry => entry.root === deleteId) : undefined
  if (deleteId && !deleteTarget) setDeleteId(null)

  const focusHeading = useCallback(() => {
    if (!heading.current?.closest('[inert]')) heading.current?.focus({ preventScroll: true })
  }, [])
  const matches = saved.filter(entry => {
    const resource = entry.items[entry.root]
    const matchesType = libraryFilters ? libraryFilters.matches(entry) : kind === 'all' || resource.kind === kind
    return matchesType && resource.name.toLowerCase().includes(search.toLowerCase().trim())
  })
  const tags = ready ? libraryFilters?.tags : undefined
  return (
    <section className={inPanel ? 'resource-panel-content resource-library-panel' : 'resource-library'}
      aria-labelledby={inPanel ? undefined : titleId} aria-hidden={!active} inert={!active}>
      <div className="resource-library-content">
        <Heading id={titleId} ref={heading} tabIndex={-1}>Resources</Heading>
        {(ready || !signedIn) && <p className="resource-note">
          {ready ? 'Saved to your account.' : 'Sign in to access your saved resources.'}
        </p>}
        <div className="resource-library-filters">
          <input ref={searchField} type="search" aria-label="Search saved resources" placeholder={inPanel ? 'Search resources' : 'Search'} value={search}
            onChange={event => setSearch(event.target.value)} />
          {ready && libraryFilters && <p className="resource-note resource-library-count" role="status">
            {matches.length} {matches.length === 1 ? 'resource' : 'resources'}
          </p>}
          {!!tags?.length && (
            <button type="button" className="resource-filter-clear" aria-label="Clear filters" title="Clear filters" onClick={() => {
              searchField.current?.focus()
              libraryFilters?.clear()
            }}><span>Clear filters</span><X size={16} aria-hidden="true" /></button>
          )}
          {inPanel && <ResourceChoiceMenu value={kind} options={filters} label="Filter saved resources" onChange={setKind} />}
          {ready && onOpenFilters && (
            <button className="resource-type-trigger resource-filter-opener" type="button" ref={filterOpenerRef}
              aria-label="Filters" aria-expanded={false} aria-controls="workspace-sidebar-content" onClick={onOpenFilters}>
              <ListFilter size={16} aria-hidden="true" /><span>Filters</span>
            </button>
          )}
        </div>
        {!!tags?.length && (
          <div className="resource-filter-tags" role="group" aria-label="Active filters">
            {tags.map(({ id, label, remove }) => (
              <button key={id} type="button" className="resource-filter-tag" aria-label={`Remove filter: ${label}`}
                title={label} onClick={event => {
                  const next = event.currentTarget.nextElementSibling
                  if (next instanceof HTMLButtonElement) next.focus()
                  else searchField.current?.focus()
                  remove()
                }}>
                <span>{label}</span><X size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {ready && !matches.length && <p className="resource-note">{saved.length
          ? (tags?.length ? 'No resources match these filters.' : 'No resources match your search.')
          : 'Save a table, chart, or data file from Agent to see it here.'}</p>}
        <ul className="resource-library-list">
          {matches.map(entry => {
            const resource = entry.items[entry.root]
            const date = new Date(entry.savedAt)
            return <li key={entry.root}>
              <ResourceIcon resource={resource} />
              <div><ItemHeading>{resource.name}</ItemHeading><p>{resourceLabel(resource)} · <time dateTime={date.toISOString()}
                title={date.toLocaleString()}>{date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></p></div>
              <div className="resource-actions">
                <button type="button" onClick={() => onUse(entry)}>Use in Agent</button>
                <IconButton type="button" className="resource-icon-action" tooltip="Open" label={`Open ${resource.name}`}
                  onClick={() => onOpen(entry)}>
                  <Eye size={16} strokeWidth={1.65} aria-hidden="true" />
                </IconButton>
                <IconButton type="button" className="resource-icon-action" tooltip="Delete"
                  label={`Delete ${resource.name} from Resources`} aria-haspopup="dialog"
                  onClick={event => {
                    event.currentTarget.focus({ preventScroll: true })
                    setDeleteId(entry.root)
                  }}>
                  <Trash2 size={16} strokeWidth={1.65} aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          })}
        </ul>
      </div>
      {deleteTarget && (
        <DeleteConfirmationDialog
          title="Delete resource?"
          description={<>Delete <strong>{deleteTarget.items[deleteTarget.root].name}</strong> from your saved resources?</>}
          onConfirm={() => {
            onDelete(deleteTarget.root)
            setDeleteId(null)
          }}
          onClose={() => setDeleteId(null)}
          focusFallback={focusHeading}
        />
      )}
    </section>
  )
}
