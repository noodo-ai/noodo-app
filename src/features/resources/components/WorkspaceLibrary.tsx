import { useRef, useState } from 'react'
import { ResourceIcon } from './ResourceResults'
import { ResourceChoiceMenu } from './ResourceChoiceMenu'
import { resourceLabel, type Resource, type SavedResource } from '../types'

type ResourceFilterKind = Resource['kind'] | 'all'

const filters = [
  { value: 'all', label: 'All types' },
  { value: 'table', label: 'Tables' },
  { value: 'chart', label: 'Charts' },
  { value: 'csv', label: 'Data files' },
] as const satisfies { value: ResourceFilterKind; label: string }[]

export function WorkspaceLibrary({ saved, ready, signedIn, onImport, importError, onOpen, onUse, onRemove }: {
  saved: SavedResource[]
  ready: boolean
  signedIn: boolean
  onImport?: () => void
  importError?: string
  onOpen: (entry: SavedResource) => void
  onUse: (entry: SavedResource) => void
  onRemove: (root: string) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<ResourceFilterKind>('all')
  const matches = saved.filter(entry => {
    const resource = entry.items[entry.root]
    return (kind === 'all' || resource.kind === kind) && resource.name.toLowerCase().includes(search.toLowerCase().trim())
  })
  return (
    <section className="content-surface workspace-library" aria-labelledby="workspace-title">
      <div className="workspace-library-content">
        <h1 id="workspace-title" ref={heading} tabIndex={-1}>Workspace</h1>
        {(ready || !signedIn) && <p className="resource-note">
          {ready ? 'Saved to your account.' : 'Sign in to access your saved resources.'}
        </p>}
        {onImport && <button className="text-action" type="button" onClick={onImport}>Import resources from this browser</button>}
        {importError && <p role="alert" className="resource-note">{importError}</p>}
        <div className="resource-library-filters">
          <input type="search" aria-label="Search saved resources" placeholder="Search resources" value={search}
            onChange={event => setSearch(event.target.value)} />
          <ResourceChoiceMenu value={kind} options={filters} label="Filter saved resources" onChange={setKind} />
        </div>
        {ready && !matches.length && <p className="resource-note">{saved.length
          ? 'No resources match your search.' : 'Save a table, chart, or data file from Agent to see it here.'}</p>}
        <ul className="resource-library-list">
          {matches.map(entry => {
            const resource = entry.items[entry.root]
            const date = new Date(entry.savedAt)
            return <li key={entry.root}>
              <ResourceIcon resource={resource} />
              <div><h2>{resource.name}</h2><p>{resourceLabel(resource)} · <time dateTime={date.toISOString()}
                title={date.toLocaleString()}>{date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></p></div>
              <div className="resource-actions">
                <button type="button" onClick={() => onOpen(entry)}>Open</button>
                <button type="button" onClick={() => onUse(entry)}>Use in Agent</button>
                <button type="button" aria-label={`Remove ${resource.name} from Workspace`} onClick={() => {
                  if (!window.confirm(`Remove “${resource.name}” from Workspace?`)) return
                  heading.current?.focus({ preventScroll: true })
                  onRemove(entry.root)
                }}>Remove</button>
              </div>
            </li>
          })}
        </ul>
      </div>
    </section>
  )
}
