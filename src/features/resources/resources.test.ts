import { expect, it } from 'vitest'
import { buildResourceContext } from './context'
import { exportCsv, parseCsv } from './csv'
import { createEvaluator } from './evaluate'
import { applyOperations, changeResource } from './operations'
import { resourceClosure } from './replay'
import { EMPTY_BOARD, type Board, type Operation } from './types'
import { attachSavedResource } from './workspace'

function csv(id: string, data: string): Board['items'][string] {
  return { id, name: id, kind: 'csv', ...parseCsv(data), updatedAt: 0 }
}

const original = csv('orders', 'placed,order_id,status,sku,refund\n2026-11-02,A,paid,001,0.1\n2026-11-03,A,paid,001,0.2\n2026-11-04,B,cancelled,002,99\n2026-11-10,C,paid,003,4')
const base = { ...EMPTY_BOARD, items: { orders: original }, inputs: ['orders'] }
const aggregate: Operation[] = [
  { op: 'derive_table', key: 'weekly', name: 'Weekly', source: 'orders', query: {
    filters: [{ column: 'status', operator: 'neq', value: 'cancelled' }],
    groupBy: [{ column: 'placed', bucket: 'week' }],
    metrics: [{ name: 'orders', aggregate: 'count_distinct', column: 'order_id' },
      { name: 'refunds', aggregate: 'sum', column: 'refund' }],
    sort: [{ column: 'placed', direction: 'asc' }],
  } },
  { op: 'create_chart', key: 'trend', name: 'Refunds', source: '$weekly', query: {
    type: 'line', dimension: { column: 'placed' }, metric: { name: 'refunds', aggregate: 'sum', column: 'refunds' },
  } },
]

it('reads BOM, quoted headers and fields, line breaks, nulls and identifier text, then exports a round trip', () => {
  const parsed = parseCsv('\uFEFF"sku","Description, short",order_id,cost\r\n0001,"a ""quote""\r\nand a comma,",0123,\r\n0002,"",0012,1.00\r\n')
  expect(parsed.columns.map(column => column.type)).toEqual(['text', 'text', 'text', 'number'])
  const id = 'data'
  const data = createEvaluator({ [id]: { id, name: id, kind: 'csv', ...parsed, updatedAt: 0 } }).table(id)
  expect(data.rows).toEqual([['0001', 'a "quote"\r\nand a comma,', '0123', null], ['0002', null, '0012', 1]])
  expect(parseCsv(exportCsv(data)).raw).toEqual([
    ['0001', 'a "quote"\r\nand a comma,', '0123', ''], ['0002', '', '0012', '1'],
  ])
  expect(() => parseCsv('a,b\n1')).toThrow('record 2 has 1 fields')
  expect(() => parseCsv('a,b\n"open,1')).toThrow('unclosed quote')
  expect(() => parseCsv('a,a')).toThrow('unique')
})

it('deterministically groups UTC weeks, excludes cancelled rows, counts distinct order IDs, and sums decimal amounts', () => {
  const result = applyOperations(base, aggregate, ['orders'])
  const [table, chart] = result.created
  const evaluate = createEvaluator(result.board.items)
  expect(evaluate.table(table).rows).toEqual([['2026-11-02', 1, 0.3], ['2026-11-09', 1, 4]])
  const resource = result.board.items[chart]
  expect(resource.kind === 'chart' && evaluate.chart(resource).points).toEqual([
    { label: '2026-11-02', value: 0.3 }, { label: '2026-11-09', value: 4 },
  ])
  const updated = applyOperations(result.board, [{ op: 'update_chart', target: chart, name: 'Weekly bars', query: { type: 'bar' } }], [chart])
  expect(updated.created).toEqual([])
  expect(updated.board.items[chart]).toMatchObject({ id: chart, name: 'Weekly bars', query: { type: 'bar' }, source: { id: table } })
  expect(changeResource(updated.board, chart, { type: 'undo' }).items[chart]).toMatchObject({ id: chart, name: 'Refunds', query: { type: 'line' } })
})

it('edits manual rows and formula columns, validates failed changes atomically, and stages destructive scopes', () => {
  const { board, created: [id] } = applyOperations(EMPTY_BOARD, [{
    op: 'create_table', key: 'manual', name: 'Manual', columns: [{ name: 'cost', type: 'number' }, { name: 'orders', type: 'number' }],
  }], [])
  const edited = applyOperations(board, [{
    op: 'edit_table', target: id, append: [[12.5, 2], [8, 0]],
    calculations: [{ name: 'per_order', operator: 'divide', left: { column: 'cost' }, right: { column: 'orders' } }],
  }], [id]).board
  expect(createEvaluator(edited.items).table(id).rows).toEqual([[12.5, 2, 6.25], [8, 0, null]])
  const manual = changeResource(edited, id, { type: 'cell', row: 2, column: 'orders', value: '4' })
  expect(createEvaluator(manual.items).table(id).rows[1]).toEqual([8, 4, 2])
  expect(() => applyOperations(manual, [
    { op: 'edit_table', target: id, setCells: [{ row: 1, column: 'cost', value: 9 }] },
    { op: 'edit_table', target: id, setCells: [{ row: 2, column: 'cost', value: 'invalid' }] },
  ], [id])).toThrow('cost:')
  expect(createEvaluator(manual.items).table(id).rows[0][0]).toBe(12.5)
  const proposal = applyOperations(manual, [{ op: 'edit_table', target: id, dropColumns: ['per_order'], replaceRows: [] }], [id])
  expect(proposal.impacts).toEqual(['Manual: Remove per_order from 2 rows.', 'Manual: Replace 2 rows with 0 rows.'])
})

it('rebinds a saved chart and its dependency chain with a mapped CSV without mutating the source snapshot', () => {
  const result = applyOperations(base, aggregate, ['orders'])
  const [table, chart] = result.created
  const saved = resourceClosure(result.board.items, chart)
  const missing = csv('replacement', 'placed,order_id,status,sku,amount\n2026-11-20,New,paid,001,6')
  const board = { ...result.board, items: { ...saved, replacement: missing } }
  expect(() => applyOperations(board, [{ op: 'replay', target: chart, source: 'replacement' }], [chart, 'replacement'])).toThrow('Missing “refund”')
  const replay = applyOperations(board, [{
    op: 'replay', target: chart, source: 'replacement', mapping: [{ column: 'refund', from: 'amount' }],
  }], [chart, 'replacement'])
  expect(replay.created).toEqual([])
  expect(createEvaluator(replay.board.items).table(table).rows).toEqual([['2026-11-16', 1, 6]])
  expect(createEvaluator(saved).table(table).rows).toHaveLength(2)
  expect(Object.keys(resourceClosure(replay.board.items, chart))).toEqual([chart, table, 'replacement'])
})

it('scopes explicit same-name references by stable ID and only provides a bounded data sample', () => {
  const other = { ...original, id: 'other', name: 'orders' }
  const board = { ...base, items: { ...base.items, other } }
  const context = buildResourceContext(board, ['other', 'orders'])
  expect(context.references).toEqual(['other', 'orders'])
  expect(context.items[0].sample).toHaveLength(3)
  expect(context.items[0].stats?.find(field => field.column === 'order_id')?.distinct).toBe(3)
  expect(() => applyOperations(board, aggregate, ['other'])).toThrow('outside this request')
})

it('fits the complete encoded context while retaining all explicit references', () => {
  const source = parseCsv(`${Array.from({ length: 16 }, (_, index) => `label${index}`).join(',')}\n` +
    Array(3).fill(Array(16).fill('汉'.repeat(119)).join(',')).join('\n'))
  const files = Array.from({ length: 12 }, (_, index) => ({
    ...source, id: crypto.randomUUID(), name: `${'数'.repeat(132)}${index}.csv`, kind: 'csv' as const, updatedAt: 0,
  }))
  const items = Object.fromEntries(files.map(file => [file.id, file]))
  const references = files.map(file => file.id)
  const context = buildResourceContext({ ...EMPTY_BOARD, items }, references)
  expect(context.references).toEqual(references)
  expect(context.items.map(item => item.id)).toEqual(references)
  expect(context.items[0].sample).toHaveLength(3)
  expect(JSON.stringify(context).length).toBeLessThanOrEqual(24_000)
})

it('checks removed columns against the final batch and stages split overwrites', () => {
  const { board, created: [manual, derived] } = applyOperations(EMPTY_BOARD, [
    { op: 'create_table', key: 't', name: 'Input', columns: [{ name: 'Item', type: 'text' }, { name: 'Amount', type: 'number' }] },
    { op: 'edit_table', target: '$t', append: [['A', 1], ['B', 2]] },
    { op: 'derive_table', key: 'd', name: 'Derived', source: '$t', query: { select: ['Item', 'Amount'] } },
  ], [])
  const grouped = applyOperations(board, [{
    op: 'update_table', target: derived,
    query: { select: [], groupBy: [{ column: 'Item' }], metrics: [{ name: 'Count', aggregate: 'count_rows' }] },
  }], [derived])
  expect(grouped.impacts).toContain('Derived: Remove Amount from the result.')
  const patched = applyOperations(board, [
    { op: 'edit_table', target: manual, columns: [{ column: 'Amount', name: 'Revenue' }] },
    { op: 'update_table', target: derived, query: { select: ['Item', 'Revenue'] } },
  ], [manual, derived])
  expect(createEvaluator(patched.board.items).table(derived).columns.map(column => column.name)).toEqual(['Item', 'Revenue'])
  const overwrite = applyOperations(board, [
    { op: 'edit_table', target: manual, setCells: [{ row: 1, column: 'Amount', value: 10 }] },
    { op: 'edit_table', target: manual, setCells: [{ row: 2, column: 'Amount', value: 20 }] },
  ], [manual])
  expect(overwrite.impacts).toContain('Input: Overwrite 2 cells across 2 rows.')
  expect(createEvaluator(board.items).table(manual).rows).toEqual([['A', 1], ['B', 2]])
})

it('attaches saved dependencies without replacing an existing draft resource version', () => {
  const { board, created: [, chart] } = applyOperations(base, aggregate, ['orders'])
  const snapshot = { root: chart, items: resourceClosure(board.items, chart), savedAt: 0 }
  const draft = changeResource(base, 'orders', { type: 'column', column: 'sku', value: 'number' })
  const attached = attachSavedResource(draft, snapshot)
  expect(attached.items.orders).toBe(draft.items.orders)
  expect(attached.history).toBe(draft.history)
  expect(attached.inputs).toHaveLength(3)
  expect(attachSavedResource(attached, snapshot)).toBe(attached)
  const incompatible = changeResource(base, 'orders', { type: 'column', column: 'refund', value: 'text' })
  expect(() => attachSavedResource(incompatible, snapshot)).toThrow()
  expect(incompatible.items[chart]).toBeUndefined()
})

it('refreshes dependent charts for shared query changes and keeps chart filters local', () => {
  const result = applyOperations(base, aggregate, ['orders'])
  const [table, chart] = result.created
  const changed = applyOperations(result.board, [{ op: 'update_table', target: table, query: { filters: [] } }], [table])
  expect(changed.changes).toContainEqual({ id: chart, description: 'Refreshed from its source table' })
  const filtered = applyOperations(changed.board, [{
    op: 'update_chart', target: chart, query: {
      type: 'metric', filters: [{ column: 'placed', operator: 'eq', value: '2026-11-09' }],
    },
  }], [chart]).board
  const evaluate = createEvaluator(filtered.items)
  expect(evaluate.table(table).rows).toEqual([['2026-11-02', 2, 99.3], ['2026-11-09', 1, 4]])
  const resource = filtered.items[chart]
  expect(resource.kind === 'chart' && evaluate.chart(resource).points).toEqual([{ label: null, value: 4 }])
})
