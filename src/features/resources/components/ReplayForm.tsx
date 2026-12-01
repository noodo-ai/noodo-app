import { useState } from 'react'
import { replayTarget } from '../replay'
import type { Board, Column, CsvResource } from '../types'

export interface ReplayRequest {
  source: string
  mapping: { column: string; from: string }[]
}

function ColumnMapping({ columns, csv, onRun }: {
  columns: Column[]
  csv: CsvResource
  onRun: (request: ReplayRequest) => boolean
}) {
  const [choices, setChoices] = useState<Record<string, string>>({})
  return (
    <form className="resource-mapping" onSubmit={event => {
      event.preventDefault()
      onRun({ source: csv.id, mapping: columns.map(column => ({
        column: column.name, from: Object.hasOwn(choices, column.name) ? choices[column.name] : column.name,
      })) })
    }}>
      <p className="resource-note">Match the expected source fields to columns in the replacement CSV.</p>
      {columns.map(column => {
        const actual = csv.columns.find(item => item.name === column.name)
        const matches = csv.columns.filter(item => item.type === column.type)
        const selected = Object.hasOwn(choices, column.name) ? choices[column.name] : actual?.type === column.type ? column.name : ''
        return <label key={column.name} className="resource-mapping-row">
          <span>{column.name} <small>{column.type}</small>
            {!selected && <small className="mapping-issue">{actual
              ? `The CSV column is ${actual.type}. Select a ${column.type} column or correct its type in the CSV preview.`
              : `Missing “${column.name}”.`}</small>}</span>
          <select required value={selected} aria-label={`Map ${column.name}`}
            onChange={event => setChoices(current => ({ ...current, [column.name]: event.target.value }))}>
            <option value="">Choose column</option>
            {matches.map(item => <option value={item.name} key={item.name}>{item.name}</option>)}
          </select>
        </label>
      })}
      <div className="resource-actions"><button type="submit">Run calculation</button></div>
    </form>
  )
}

export function ReplayForm({ id, board, onRun }: {
  id: string
  board: Board
  onRun: (request: ReplayRequest) => boolean
}) {
  const { source, columns, consumer } = replayTarget(board.items, id)
  const uploads = Object.values(board.items).filter((resource): resource is CsvResource => resource.kind === 'csv' && resource.id !== source)
  const [selected, setSelected] = useState('')
  const [open, setOpen] = useState(false)
  const csv = uploads.find(item => item.id === selected)
  return (
    <div className="replay-form">
      <div className="resource-actions">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Run with CSV</button>
      </div>
      {open && <div className="resource-replay-options">
        {uploads.length ? (
          <label>Replacement CSV
            <select aria-label="Replacement CSV" value={csv?.id ?? ''} onChange={event => setSelected(event.target.value)}>
              <option value="">Choose CSV</option>
              {uploads.map(item => <option key={item.id} value={item.id}>{item.name} · {item.id.slice(0, 5)}</option>)}
            </select>
          </label>
        ) : <p className="resource-note">Attach a replacement CSV in the composer first.</p>}
        {csv && <>
          {consumer.id !== id && <p className="resource-note">Updates the source calculation in {consumer.name} and refreshes its dependent charts.</p>}
          <ColumnMapping key={csv.id} columns={columns} csv={csv} onRun={request => {
            const applied = onRun(request)
            if (applied) {
              setSelected('')
              setOpen(false)
            }
            return applied
          }} />
        </>}
      </div>}
    </div>
  )
}
