import { createEvaluator } from './evaluate'
import { getSource, MAX_CONTEXT_ITEMS, type Board, type Cell, type ResourceContext, type ResourceContextItem } from './types'

const MAX_CONTEXT_LENGTH = 24_000
const SAMPLE_COLUMNS = 16

function sampleValue(value: Cell): Cell {
  return typeof value === 'string' ? value.slice(0, 120) : value
}

export function buildResourceContext(board: Board, references: string[]): ResourceContext {
  const explicit = [...new Set(references)].filter(id => Object.hasOwn(board.items, id)).slice(0, MAX_CONTEXT_ITEMS)
  const candidates = new Set(explicit)
  for (const id of candidates) {
    const source = getSource(board.items[id])
    if (source && Object.hasOwn(board.items, source.id)) candidates.add(source.id)
  }
  const newest = Object.values(board.items).sort((a, b) => b.updatedAt - a.updatedAt)
  newest.forEach(resource => candidates.add(resource.id))
  const items: ResourceContextItem[] = [...candidates].slice(0, MAX_CONTEXT_ITEMS).map(id => {
    const resource = board.items[id]
    const item: ResourceContextItem = { id, name: resource.name, kind: resource.kind }
    const source = getSource(resource)
    if (source) item.source = { id: source.id, name: board.items[source.id]?.name ?? 'Unavailable source' }
    if (resource.kind === 'table') item.mode = resource.mode
    return item
  })
  const context: ResourceContext = { version: 1, references: explicit, items }
  let length = JSON.stringify(context).length
  const enrich = (item: ResourceContextItem, details: Partial<ResourceContextItem>) => {
    const additional = JSON.stringify({ ...item, ...details }).length - JSON.stringify(item).length
    if (length + additional > MAX_CONTEXT_LENGTH) return
    Object.assign(item, details)
    length += additional
  }
  const evaluator = createEvaluator(board.items)
  for (const item of items) {
    if (item.kind === 'chart') continue
    const data = evaluator.table(item.id)
    enrich(item, { rowCount: data.rows.length, columnCount: data.columns.length })
    enrich(item, { columns: data.columns })
  }
  for (const [index, item] of items.entries()) {
    const resource = board.items[item.id]
    const definition = 'query' in resource ? resource.query
      : resource.kind === 'table' && resource.calculations.length ? resource.calculations : undefined
    if (definition) enrich(item, { definition: JSON.stringify(definition).slice(0, 1800) })
    if (resource.kind !== 'chart') {
      if (explicit.includes(item.id) || index < 4) {
        const data = evaluator.table(item.id)
        const sample = data.rows.slice(0, 3).map(row => row.slice(0, SAMPLE_COLUMNS).map(sampleValue))
        const stats = data.columns.slice(0, SAMPLE_COLUMNS).map((column, index) => {
          const values = new Set<Cell>()
          let nonEmpty = 0
          let min: string | number | undefined
          let max: string | number | undefined
          for (const row of data.rows) {
            const value = row[index]
            if (value === null) continue
            nonEmpty++
            values.add(value)
            if ((column.type === 'number' || column.type === 'date') && (typeof value === 'number' || typeof value === 'string')) {
              if (min === undefined || value < min) min = value
              if (max === undefined || value > max) max = value
            }
          }
          return { column: column.name, nonEmpty, distinct: values.size, min, max }
        })
        enrich(item, { sample, stats })
      }
    }
  }
  return context
}
