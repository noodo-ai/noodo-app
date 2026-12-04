import { IconButton } from '../../../shared/components/IconButton'
import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { ResourceChoiceMenu } from './ResourceChoiceMenu'
import type { ManualChange } from '../operations'
import { COLUMN_TYPES, type Cell, type ManualTable, type Resource, type TableData } from '../types'

const PAGE_SIZE = 50
const PREVIEW_SIZE = 8

const columnTypes = COLUMN_TYPES.map(type => ({ value: type, label: type }))

function TableCell({ value, label, onSave }: { value: Cell; label: string; onSave?: (value: string) => boolean }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const display = value === null ? '' : String(value)
  const button = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  useLayoutEffect(() => {
    if (!editing && restoreFocus.current) {
      restoreFocus.current = false
      button.current?.focus()
    }
  }, [editing])
  if (!onSave) return <span>{display || '—'}</span>
  const close = (restore: boolean) => {
    restoreFocus.current = restore
    setEditing(false)
  }
  const commit = (restore: boolean) => {
    if (draft === display || onSave(draft)) close(restore)
  }
  if (editing) return <input className="resource-cell-edit" aria-label={label} value={draft} maxLength={24000}
    autoFocus onChange={event => setDraft(event.target.value)} onBlur={() => commit(false)}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Enter') {
        event.preventDefault()
        commit(true)
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close(true)
      }
    }} />
  return <button ref={button} type="button" className="resource-cell" aria-label={`Edit ${label}: ${display || 'Empty'}`} onClick={() => {
    setDraft(display)
    setEditing(true)
  }}>{display || '—'}</button>
}

export function DataTable({ data, resource, expanded, onChange }: {
  data: TableData
  resource: Resource
  expanded: boolean
  onChange?: (change: ManualChange) => boolean
}) {
  const [page, setPage] = useState(0)
  const manual: ManualTable | undefined = resource.kind === 'table' && resource.mode === 'manual' ? resource : undefined
  const pageCount = Math.max(1, Math.ceil(data.rows.length / PAGE_SIZE))
  const activePage = Math.min(page, pageCount - 1)
  const start = expanded ? activePage * PAGE_SIZE : 0
  const limit = expanded ? PAGE_SIZE : PREVIEW_SIZE
  const rows = data.rows.slice(start, start + limit)
  return (
    <div className="data-table-region">
      {expanded && manual && onChange && <div className="resource-actions">
        <button type="button" onClick={() => {
          if (onChange({ type: 'append' })) setPage(Math.floor(data.rows.length / PAGE_SIZE))
        }}><Plus size={14} aria-hidden="true" /> Add row</button>
      </div>}
      <div className="data-table-scroll" tabIndex={0} aria-label={`${resource.name} data`}>
        <table className="data-table">
          <thead><tr>
            <th scope="col" className="table-row-index" aria-label="Row number">#</th>
            {data.columns.map((column, index) => <th key={column.name} scope="col">
              <div>{column.name}</div>
              {resource.kind === 'csv' && onChange ? (
                <ResourceChoiceMenu column label={`Type for ${column.name}`} value={column.type} options={columnTypes}
                  onChange={value => onChange({ type: 'column', column: column.name, value })} />
              ) : <small>{column.type}{manual && index >= manual.columns.length ? ' · formula' : ''}</small>}
            </th>)}
          </tr></thead>
          <tbody>
            {rows.map((row, index) => <tr key={start + index}>
              <th scope="row" className="table-row-index">{start + index + 1}</th>
              {row.map((value, cell) => {
                const column = data.columns[cell].name
                return <td key={column}><TableCell value={value} label={`${column}, row ${start + index + 1}`}
                  onSave={expanded && manual && onChange && cell < manual.columns.length
                    ? next => onChange({ type: 'cell', row: start + index + 1, column, value: next }) : undefined} /></td>
              })}
            </tr>)}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="resource-note">{manual && onChange ? 'No rows yet. Add a row to enter data.' : 'No rows to display.'}</p>}
      {!expanded && data.rows.length > limit && <p className="resource-note">Showing the first {limit} rows.</p>}
      {expanded && pageCount > 1 && <div className="resource-actions table-pagination">
        <IconButton type="button" label="Previous page" disabled={!activePage} onClick={() => setPage(activePage - 1)}>
          <ChevronLeft size={16} strokeWidth={1.65} aria-hidden="true" />
        </IconButton>
        <IconButton type="button" label="Next page" disabled={activePage + 1 >= pageCount} onClick={() => setPage(activePage + 1)}>
          <ChevronRight size={16} strokeWidth={1.65} aria-hidden="true" />
        </IconButton>
        <span aria-live="polite">Rows {start + 1}–{start + rows.length} of {data.rows.length}</span>
      </div>}
    </div>
  )
}
