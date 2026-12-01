import { createEvaluator, checkTableSize, columnIndex, typedCell, validateColumns } from './evaluate'
import { replayResource } from './replay'
import {
  getSource, type Board, type Cell, type ColumnType, type ManualTable, type Operation,
  type OperationResult, type Resource,
} from './types'

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'The resource could not be updated.'
}
export { errorText }

function downstream(items: Board['items'], modified: string[]): Set<string> {
  const uses = new Map<string, string[]>()
  for (const resource of Object.values(items)) {
    const source = getSource(resource)
    if (source) uses.set(source.id, [...(uses.get(source.id) ?? []), resource.id])
  }
  const affected = new Set(modified)
  const pending = [...modified]
  for (const id of pending) {
    for (const related of uses.get(id) ?? []) {
      if (!affected.has(related)) {
        affected.add(related)
        pending.push(related)
      }
    }
  }
  return affected
}

function verifyChanges(items: Board['items'], affected: Iterable<string>): ReturnType<typeof createEvaluator> {
  const evaluate = createEvaluator(items)
  for (const id of affected) {
    const resource = items[id]
    try { evaluate.verify(resource) } catch (error) {
      throw new Error(`${resource.name}: ${errorText(error)}`, { cause: error })
    }
  }
  return evaluate
}

function revised(board: Board, items: Board['items'], modified: string[]): Board {
  const history = { ...board.history }
  for (const id of modified) {
    const previous = board.items[id]
    if (previous) history[id] = [...(history[id] ?? []).slice(-9), previous]
  }
  return { ...board, items, history }
}

function manualTable(resource: Resource | undefined): ManualTable {
  if (resource?.kind !== 'table' || resource.mode !== 'manual') throw new Error('Choose an editable table.')
  return resource
}

function editTable(resource: ManualTable, op: Extract<Operation, { op: 'edit_table' }>, impacts: string[]): ManualTable {
  let { rows, columns, calculations } = resource
  const drops = new Set(op.dropColumns)
  if (drops.size) {
    const names = new Set([...columns.map(column => column.name), ...calculations.map(rule => rule.name)])
    for (const name of drops) if (!names.has(name)) throw new Error(`Column “${name}” is missing.`)
    const keep = columns.map((column, index) => ({ column, index })).filter(entry => !drops.has(entry.column.name))
    columns = keep.map(entry => entry.column)
    rows = rows.map(row => keep.map(entry => row[entry.index]))
    calculations = calculations.filter(rule => !drops.has(rule.name))
    impacts.push(`${resource.name}: Remove ${[...drops].join(', ')} from ${rows.length} rows.`)
  }
  const columnChanges = op.columns ?? []
  if (columnChanges.length) {
    const changes = new Map(columnChanges.map(change => [change.column, change]))
    if (changes.size !== columnChanges.length) throw new Error('Edit each column at most once per operation.')
    const next = [...columns]
    for (const change of columnChanges) {
      const index = columnIndex(columns, change.column)
      next[index] = { name: change.name ?? change.column, type: change.type ?? columns[index].type }
    }
    const rename = (operand: typeof calculations[number]['left']) => 'column' in operand
      ? { column: changes.get(operand.column)?.name ?? operand.column } : operand
    calculations = calculations.map(rule => ({ ...rule, left: rename(rule.left), right: rename(rule.right) }))
    if (columnChanges.some(change => change.type && change.type !== columns[columnIndex(columns, change.column)].type)) {
      rows = rows.map(row => row.map((value, index) => typedCell(value, next[index])))
      if (rows.length) impacts.push(`${resource.name}: Convert column values across ${rows.length} rows.`)
    }
    columns = next
  }
  if (op.addColumns?.length) {
    const additions = op.addColumns
    columns = [...columns, ...additions]
    checkTableSize(columns.length, rows.length)
    rows = rows.map(row => [...row, ...additions.map(() => null)])
  }
  validateColumns(columns)
  if (op.calculations?.length) {
    const rules = new Map(calculations.map(rule => [rule.name, rule]))
    for (const rule of op.calculations) {
      if (columns.some(column => column.name === rule.name)) {
        throw new Error(`“${rule.name}” is an editable column. Use a different name for the formula.`)
      }
      rules.set(rule.name, rule)
    }
    calculations = [...rules.values()]
  }
  if (op.replaceRows) {
    impacts.push(`${resource.name}: Replace ${rows.length} rows with ${op.replaceRows.length} rows.`)
    rows = []
  }
  const added = [...(op.replaceRows ?? []), ...(op.append ?? [])]
  if (added.length) {
    checkTableSize(columns.length, rows.length + added.length)
    rows = [...rows, ...added.map(row => {
      if (row.length !== columns.length) throw new Error(`Each new row needs ${columns.length} values.`)
      return row.map((value, index) => typedCell(value, columns[index]))
    })]
  }
  if (op.setCells?.length) {
    rows = [...rows]
    for (const edit of op.setCells) {
      const index = columnIndex(columns, edit.column)
      if (!Number.isInteger(edit.row) || !rows[edit.row - 1]) throw new Error(`Row ${edit.row} is unavailable.`)
      const row = [...rows[edit.row - 1]]
      row[index] = typedCell(edit.value, columns[index])
      rows[edit.row - 1] = row
    }
  }
  return { ...resource, columns, rows, calculations }
}

export function applyOperations(board: Board, operations: Operation[], allowedIds: string[], updatedAt = Date.now()): OperationResult {
  if (!Array.isArray(operations) || operations.length < 1 || operations.length > 8) {
    throw new Error('The response contains an invalid set of resource operations.')
  }
  const items = { ...board.items }
  const aliases = new Map<string, string>()
  const allowed = new Set(allowedIds)
  const created: string[] = []
  const changes: OperationResult['changes'] = []
  const impacts: string[] = []
  const modified = new Set<string>()
  const overwritten = new Map<string, Map<number, Set<string>>>()
  const resolve = (ref: string) => {
    const id = aliases.get(ref) ?? (allowed.has(ref) ? ref : '')
    if (!id || !Object.hasOwn(items, id)) throw new Error('An operation refers to a resource outside this request.')
    return id
  }
  const identity = (key: string, name: string) => {
    const alias = '$' + key
    if (!/^[a-zA-Z][\w-]{0,39}$/u.test(key) || aliases.has(alias)) throw new Error('Choose a unique result key for each new resource.')
    const id = crypto.randomUUID()
    aliases.set(alias, id)
    created.push(id)
    return { id, name, updatedAt }
  }
  for (const op of operations) {
    let resource: Resource
    let description: string | undefined
    const prior = 'target' in op ? items[resolve(op.target)] : undefined
    switch (op.op) {
      case 'create_table':
        validateColumns(op.columns)
        resource = { ...identity(op.key, op.name), kind: 'table', mode: 'manual', columns: op.columns, rows: [], calculations: [] }
        break
      case 'derive_table':
        resource = { ...identity(op.key, op.name), kind: 'table', mode: 'derived', source: { id: resolve(op.source) }, query: op.query }
        break
      case 'create_chart':
        resource = { ...identity(op.key, op.name), kind: 'chart', source: { id: resolve(op.source) }, query: op.query }
        break
      case 'update_table': {
        if (prior?.kind !== 'table' || prior.mode !== 'derived') throw new Error('Choose a derived table.')
        const query = { ...prior.query, ...op.query }
        resource = { ...prior, query, name: op.name ?? prior.name, updatedAt }
        description = [resource.name !== prior.name && 'Renamed table', op.query && 'Updated table calculation'].filter(Boolean).join(' · ')
        break
      }
      case 'update_chart': {
        if (prior?.kind !== 'chart') throw new Error('Choose a chart.')
        const sourceId = op.source ? resolve(op.source) : prior.source.id
        const source = sourceId === prior.source.id ? prior.source : { id: sourceId }
        const query = { ...prior.query, ...op.query }
        const name = op.name ?? prior.name
        if (name === prior.name && source === prior.source && JSON.stringify(query) === JSON.stringify(prior.query)) continue
        resource = { ...prior, name, source, query, updatedAt }
        description = [
          name !== prior.name && 'Renamed chart',
          query.type !== prior.query.type && `Changed to ${query.type === 'metric' ? 'a metric card' : `a ${query.type} chart`}`,
          query.color !== prior.query.color && 'Updated color',
          query.format !== prior.query.format && 'Updated number format',
          JSON.stringify(query.filters ?? []) !== JSON.stringify(prior.query.filters ?? []) && 'Updated chart filters',
          JSON.stringify(query.metric) !== JSON.stringify(prior.query.metric) && 'Updated chart metric',
          JSON.stringify(query.dimension ?? null) !== JSON.stringify(prior.query.dimension ?? null) && 'Updated chart dimension',
          source !== prior.source && 'Changed the chart source',
        ].filter(Boolean).join(' · ')
        break
      }
      case 'edit_table': {
        const table = manualTable(prior)
        resource = { ...editTable(table, op, impacts), name: op.name ?? table.name, updatedAt }
        const original = board.items[table.id]
        if (original?.kind === 'table' && original.mode === 'manual' && !op.replaceRows) {
          for (const edit of op.setCells ?? []) {
            if (edit.row > original.rows.length) continue
            const rows = overwritten.get(table.id) ?? new Map<number, Set<string>>()
            const columns = rows.get(edit.row) ?? new Set<string>()
            columns.add(edit.column)
            rows.set(edit.row, columns)
            overwritten.set(table.id, rows)
          }
        }
        description = [
          resource.name !== table.name && 'Renamed table',
          op.addColumns?.length && 'Added columns',
          op.dropColumns?.length && 'Removed columns',
          op.columns?.length && 'Edited columns',
          op.calculations?.length && 'Updated calculated columns',
          op.append?.length && `Added ${op.append.length} rows`,
          op.setCells?.length && `Edited ${op.setCells.length} cells`,
          op.replaceRows && 'Replaced rows',
        ].filter(Boolean).join(' · ')
        break
      }
      case 'replay': {
        const replacement = resolve(op.source)
        resource = replayResource(items, resolve(op.target), replacement, op.mapping, updatedAt)
        description = `Ran the calculation with ${items[replacement].name}`
        break
      }
      default: throw new Error('The response contains an unsupported resource operation.')
    }
    if (typeof resource.name !== 'string' || !resource.name.trim() || resource.name.length > 140) throw new Error('Choose a resource name between 1 and 140 characters.')
    if (resource.kind === 'chart' && !['bar', 'line', 'metric'].includes(resource.query.type)) throw new Error('Choose a bar, line, or metric chart.')
    items[resource.id] = resource
    modified.add(resource.id)
    if (description && !created.includes(resource.id)) changes.push({ id: resource.id, description })
    if (op.op === 'replay' && prior && prior.id !== resource.id) changes.push({ id: prior.id, description: 'Refreshed from the replacement CSV' })
  }
  const overwrites = [...overwritten].map(([id, rows]) => ({
    id, rows: rows.size, cells: [...rows.values()].reduce((total, columns) => total + columns.size, 0),
  }))
  if (overwrites.reduce((total, entry) => total + entry.cells, 0) > 1) {
    for (const { id, rows, cells } of overwrites) {
      impacts.push(`${items[id].name}: Overwrite ${cells} ${cells === 1 ? 'cell' : 'cells'} across ${rows} ${rows === 1 ? 'row' : 'rows'}.`)
    }
  }
  const affected = downstream(items, [...modified])
  const before = createEvaluator(board.items)
  const after = verifyChanges(items, affected)
  for (const id of affected) {
    const prior = board.items[id]
    if (prior?.kind !== 'table' || prior.mode !== 'derived') continue
    const columns = new Set(after.table(id).columns.map(column => column.name))
    const removed = before.table(id).columns.filter(column => !columns.has(column.name))
    if (removed.length) impacts.push(`${prior.name}: Remove ${removed.map(column => column.name).join(', ')} from the result.`)
  }
  const next = modified.size ? revised(board, items, [...modified]) : board
  const dependent = [...affected].filter(id => !modified.has(id))
  if (impacts.length && dependent.length) impacts.push(`Refresh ${dependent.length} dependent resources: ${dependent.map(id => items[id].name).join(', ')}.`)
  for (const id of dependent) {
    if (!changes.some(change => change.id === id)) changes.push({ id, description: 'Refreshed from its source table' })
  }
  return { board: next, created, changes, impacts }
}

export type ManualChange =
  | { type: 'cell'; row: number; column: string; value: Cell }
  | { type: 'append' }
  | { type: 'column'; column: string; value: ColumnType }
  | { type: 'undo' }

export function changeResource(board: Board, id: string, change: ManualChange): Board {
  const resource = board.items[id]
  if (!resource) throw new Error('This resource is unavailable.')
  if (change.type === 'undo') {
    const versions = board.history[id] ?? []
    const previous = versions.at(-1)
    if (!previous) throw new Error('There is no earlier version.')
    const items = { ...board.items, [id]: { ...previous, updatedAt: Date.now() } }
    verifyChanges(items, downstream(items, [id]))
    return { ...board, items, history: { ...board.history, [id]: versions.slice(0, -1) } }
  }
  if (change.type === 'column') {
    if (resource.kind !== 'csv') throw new Error('Choose a CSV column to retype.')
    const index = columnIndex(resource.columns, change.column)
    const columns = resource.columns.map((column, i) => i === index ? { ...column, type: change.value } : column)
    const items = { ...board.items, [id]: { ...resource, columns, updatedAt: Date.now() } }
    verifyChanges(items, downstream(items, [id]))
    return revised(board, items, [id])
  }
  const table = manualTable(resource)
  const op: Extract<Operation, { op: 'edit_table' }> = change.type === 'append'
    ? { op: 'edit_table', target: id, append: [table.columns.map(() => null)] }
    : { op: 'edit_table', target: id, setCells: [{ row: change.row, column: change.column, value: change.value }] }
  return applyOperations(board, [op], [id]).board
}
