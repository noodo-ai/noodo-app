import { createEvaluator } from './evaluate'
import { getSource, type Board, type ChartResource, type Column, type DerivedTable } from './types'

export function replayTarget(items: Board['items'], id: string): {
  consumer: ChartResource | DerivedTable
  source: string
  columns: Column[]
} {
  let consumer = items[id]
  while (consumer && (consumer.kind === 'chart' || consumer.kind === 'table' && consumer.mode === 'derived')) {
    const source = items[consumer.source.id]
    if (!source || source.kind === 'chart') break
    if (consumer.source.fields || source.kind === 'csv' || source.mode === 'manual') {
      const columns = createEvaluator(items).sourceData(consumer.source).columns
      return { consumer, source: source.id, columns }
    }
    consumer = source
  }
  throw new Error('Choose a derived table or chart with a source table.')
}

export function replayResource(items: Board['items'], target: string, source: string, mapping: { column: string; from: string }[] | undefined, updatedAt: number): ChartResource | DerivedTable {
  const plan = replayTarget(items, target)
  const incoming = items[source]
  if (incoming?.kind !== 'csv') throw new Error('Choose a replacement CSV file.')
  const match = new Map(mapping?.map(entry => [entry.column, entry.from]))
  if (match.size !== (mapping?.length ?? 0) || [...match.keys()].some(name => !plan.columns.some(column => column.name === name))) {
    throw new Error('Each expected column can be mapped once.')
  }
  const issues: string[] = []
  const fields = plan.columns.map(column => {
    const from = match.get(column.name) ?? column.name
    const actual = incoming.columns.find(item => item.name === from)
    if (!actual) issues.push(`Missing “${from}” for “${column.name}”`)
    else if (actual.type !== column.type) issues.push(`“${from}” is ${actual.type}; “${column.name}” needs ${column.type}`)
    return { column, from }
  })
  if (issues.length) throw new Error(issues.join('. ') + '. Review the CSV column types or adjust the mapping in Preview → Run with CSV.')
  return { ...plan.consumer, source: { id: source, fields }, updatedAt }
}

export function resourceClosure(items: Board['items'], root: string): Board['items'] {
  const entries: [string, Board['items'][string]][] = []
  const visited = new Set<string>()
  let id: string | undefined = root
  while (id !== undefined) {
    const resource: Board['items'][string] = items[id]
    if (!resource || visited.has(id)) throw new Error('A required resource is unavailable.')
    visited.add(id)
    entries.push([id, resource])
    id = getSource(resource)?.id
  }
  return Object.fromEntries(entries)
}
