import { MAX_CELLS, MAX_COLUMNS, MAX_ROWS, parseCell } from './csv'
import {
  COLUMN_TYPES, type Board, type Calculation, type Cell, type ChartResource, type Column,
  type Dimension, type Filter, type Metric, type Resource, type Source, type TableData, type TableQuery,
} from './types'

export function columnIndex(columns: Column[], name: string): number {
  const index = columns.findIndex(column => column.name === name)
  if (index < 0) throw new Error(`Column “${name}” is missing.`)
  return index
}

export function checkTableSize(columns: number, rows: number): void {
  if (columns < 1 || columns > MAX_COLUMNS || rows > MAX_ROWS || columns * rows > MAX_CELLS) {
    throw new Error('The table exceeds the supported column, row, or cell limit.')
  }
}

export function validateColumns(columns: Column[]): void {
  checkTableSize(columns.length, 0)
  const names = new Set<string>()
  for (const { name, type } of columns) {
    if (typeof name !== 'string' || !name.trim() || name.length > 120 || name !== name.trim()) {
      throw new Error('Column names must be non-empty, trimmed, and at most 120 characters.')
    }
    if (names.has(name)) throw new Error(`Column “${name}” appears more than once.`)
    if (!COLUMN_TYPES.includes(type)) throw new Error(`Choose a supported type for “${name}”.`)
    names.add(name)
  }
}

export function typedCell(cell: Cell, column: Column): Cell {
  if (cell !== null && typeof cell !== 'string' && typeof cell !== 'number' && typeof cell !== 'boolean') {
    throw new Error(`Invalid value in “${column.name}”.`)
  }
  try {
    return parseCell(cell, column.type)
  } catch (error) {
    if (error instanceof Error) throw new Error(`${column.name}: ${error.message}`, { cause: error })
    throw error
  }
}

function numeric(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    throw new Error('A calculation exceeded the supported numeric range.')
  }
  return value
}

interface Decimal { coefficient: bigint; scale: number }

function decimal(value: number): Decimal {
  const [mantissa, exponent = '0'] = value.toString().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  return { coefficient: BigInt(whole + fraction), scale: fraction.length - Number(exponent) }
}

function add(left: Decimal, right: Decimal): Decimal {
  const scale = Math.max(left.scale, right.scale)
  return {
    coefficient: left.coefficient * 10n ** BigInt(scale - left.scale) +
      right.coefficient * 10n ** BigInt(scale - right.scale),
    scale,
  }
}

function asNumber(value: Decimal): number {
  return Number(`${value.coefficient}e${-value.scale}`)
}

function calculation(data: TableData, rule: Calculation): TableData {
  const existing = data.columns.findIndex(column => column.name === rule.name)
  const column: Column = { name: rule.name, type: 'number' }
  const operand = (value: Calculation['left']) => {
    if ('number' in value) {
      numeric(value.number)
      return () => value.number
    }
    const index = columnIndex(data.columns, value.column)
    if (data.columns[index].type !== 'number') throw new Error(`“${value.column}” must be a number for this formula.`)
    return (row: Cell[]) => row[index] as number | null
  }
  const left = operand(rule.left)
  const right = operand(rule.right)
  const columns = existing < 0 ? [...data.columns, column] : data.columns.map((item, index) => index === existing ? column : item)
  validateColumns(columns)
  checkTableSize(columns.length, data.rows.length)
  const rows = data.rows.map(row => {
    const a = left(row)
    const b = right(row)
    let value: Cell = null
    if (a !== null && b !== null) {
      switch (rule.operator) {
        case 'add': value = numeric(asNumber(add(decimal(a), decimal(b)))); break
        case 'subtract': value = numeric(asNumber(add(decimal(a), decimal(-b)))); break
        case 'multiply': {
          const x = decimal(a)
          const y = decimal(b)
          value = numeric(asNumber({ coefficient: x.coefficient * y.coefficient, scale: x.scale + y.scale }))
          break
        }
        case 'divide': value = b === 0 ? null : numeric(Number((a / b).toPrecision(15))); break
        default: throw new Error('The formula uses an unsupported operator.')
      }
    }
    if (existing < 0) return [...row, value]
    const next = [...row]
    next[existing] = value
    return next
  })
  return { columns, rows }
}

function compare(left: Cell, right: Cell, type?: Column['type']): number {
  if (left === right) return 0
  if (left === null) return 1
  if (right === null) return -1
  if (type === 'date') return Date.parse(String(left)) - Date.parse(String(right))
  return left < right ? -1 : 1
}

function predicate(columns: Column[], filter: Filter): (row: Cell[]) => boolean {
  const index = columnIndex(columns, filter.column)
  const column = columns[index]
  if (filter.operator === 'is_empty') return row => row[index] === null
  if (filter.operator === 'is_not_empty') return row => row[index] !== null
  if (filter.value === undefined || filter.value === null) throw new Error(`Filter “${column.name}” needs a value.`)
  const value = typedCell(filter.value, column)
  if (value === null) throw new Error(`Filter “${column.name}” needs a value.`)
  if (filter.operator === 'contains') {
    if (column.type !== 'text') throw new Error(`“${column.name}” must be text for a contains filter.`)
    return row => typeof row[index] === 'string' && row[index].includes(String(value))
  }
  const test = (comparison: number) => {
    switch (filter.operator) {
      case 'eq': return comparison === 0
      case 'neq': return comparison !== 0
      case 'gt': return comparison > 0
      case 'gte': return comparison >= 0
      case 'lt': return comparison < 0
      case 'lte': return comparison <= 0
      default: throw new Error('This filter uses an unsupported operator.')
    }
  }
  return row => row[index] !== null && test(compare(row[index], value, column.type))
}

function dateBucket(value: Cell, bucket: NonNullable<Dimension['bucket']>): Cell {
  if (value === null) return null
  const day = String(value).slice(0, 10)
  if (bucket === 'day') return day
  if (bucket === 'month') return `${day.slice(0, 7)}-01`
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}

function groupDimension(columns: Column[], dimension: Dimension) {
  const index = columnIndex(columns, dimension.column)
  const column = columns[index]
  const { bucket } = dimension
  if (bucket && column.type !== 'date') throw new Error(`“${column.name}” must be a date for ${bucket} grouping.`)
  return { column, value: (row: Cell[]) => bucket ? dateBucket(row[index], bucket) : row[index] }
}

function aggregate(columns: Column[], metric: Metric): (rows: Cell[][]) => Cell {
  if (metric.aggregate === 'count_rows') return rows => rows.length
  if (!metric.column) throw new Error(`Metric “${metric.name}” needs a column.`)
  const index = columnIndex(columns, metric.column)
  if (metric.aggregate === 'count') return rows => rows.reduce((count, row) => count + Number(row[index] !== null), 0)
  if (metric.aggregate === 'count_distinct') return rows => {
    const unique = new Set<Cell>()
    rows.forEach(row => { if (row[index] !== null) unique.add(row[index]) })
    return unique.size
  }
  if (columns[index].type !== 'number') throw new Error(`“${metric.column}” must be a number for ${metric.aggregate}.`)
  return rows => {
    let count = 0
    let minimum = Number.POSITIVE_INFINITY
    let maximum = Number.NEGATIVE_INFINITY
    let sum: Decimal | undefined
    for (const row of rows) {
      const value = row[index] as number | null
      if (value === null) continue
      count++
      if (metric.aggregate === 'min') minimum = Math.min(minimum, value)
      else if (metric.aggregate === 'max') maximum = Math.max(maximum, value)
      else sum = sum ? add(sum, decimal(value)) : decimal(value)
    }
    if (!count) return null
    switch (metric.aggregate) {
      case 'min': return minimum
      case 'max': return maximum
      case 'sum': return numeric(asNumber(sum!))
      case 'average': return numeric(Number((asNumber(sum!) / count).toPrecision(15)))
      default: throw new Error('This metric uses an unsupported aggregation.')
    }
  }
}

export function queryTable(data: TableData, query: TableQuery): TableData {
  const { columns, rows } = (query.calculations ?? []).reduce(calculation, data)
  const checks = (query.filters ?? []).map(filter => predicate(columns, filter))
  const filtered = checks.length ? rows.filter(row => checks.every(check => check(row))) : rows
  const dimensions = (query.groupBy ?? []).map(dimension => groupDimension(columns, dimension))
  const metrics = (query.metrics ?? []).map(metric => aggregate(columns, metric))
  let result = { columns, rows: filtered }
  if (dimensions.length || metrics.length) {
    const groups = new Map<string, { key: Cell[]; rows: Cell[][] }>()
    if (!dimensions.length) groups.set('[]', { key: [], rows: [] })
    for (const row of filtered) {
      const key = dimensions.map(dimension => dimension.value(row))
      const id = JSON.stringify(key)
      const group = groups.get(id)
      if (group) group.rows.push(row)
      else groups.set(id, { key, rows: [row] })
    }
    const groupedColumns: Column[] = [
      ...dimensions.map(dimension => dimension.column),
      ...(query.metrics ?? []).map(metric => ({ name: metric.name, type: 'number' as const })),
    ]
    validateColumns(groupedColumns)
    checkTableSize(groupedColumns.length, groups.size)
    result = { columns: groupedColumns, rows: Array.from(groups.values(), group => [...group.key, ...metrics.map(metric => metric(group.rows))]) }
  }
  if (query.sort?.length) {
    const sort = query.sort.map(rule => ({ ...rule, index: columnIndex(result.columns, rule.column) }))
    result.rows = [...result.rows].sort((a, b) => {
      for (const rule of sort) {
        const difference = compare(a[rule.index], b[rule.index], result.columns[rule.index].type)
        if (difference) return (rule.direction === 'asc' || a[rule.index] === null || b[rule.index] === null) ? difference : -difference
      }
      return 0
    })
  }
  if (query.select?.length) {
    const indices = query.select.map(name => columnIndex(result.columns, name))
    result = { columns: indices.map(index => result.columns[index]), rows: result.rows.map(row => indices.map(index => row[index])) }
    validateColumns(result.columns)
  }
  return result
}

export interface ChartData {
  points: { label: Cell; value: number | null }[]
}

export function createEvaluator(items: Board['items']) {
  const cache = new Map<string, TableData>()
  const charts = new Map<string, ChartData>()
  const visiting = new Set<string>()

  function sourceData(source: Source): TableData {
    const data = table(source.id)
    if (!source.fields) return data
    const indices = source.fields.map(({ column, from }) => {
      const index = columnIndex(data.columns, from)
      if (column.type !== data.columns[index].type) throw new Error(`“${from}” must be ${column.type} to map to “${column.name}”.`)
      return index
    })
    return { columns: source.fields.map(field => field.column), rows: data.rows.map(row => indices.map(index => row[index])) }
  }

  function table(id: string): TableData {
    const cached = cache.get(id)
    if (cached) return cached
    const resource = items[id]
    if (!resource || resource.kind === 'chart') throw new Error('The source table is unavailable.')
    if (visiting.has(id)) throw new Error('A table cannot depend on itself.')
    visiting.add(id)
    try {
      const result = resource.kind === 'csv'
        ? { columns: resource.columns, rows: resource.raw.map(row => row.map((value, index) => typedCell(value, resource.columns[index]))) }
        : resource.mode === 'manual'
          ? resource.calculations.reduce(calculation, { columns: resource.columns, rows: resource.rows })
          : queryTable(sourceData(resource.source), resource.query)
      cache.set(id, result)
      return result
    } finally {
      visiting.delete(id)
    }
  }

  function chart(resource: ChartResource): ChartData {
    const cached = charts.get(resource.id)
    if (cached) return cached
    const { query } = resource
    if (query.type !== 'metric' && !query.dimension) throw new Error('A bar or line chart needs a dimension.')
    if (query.color && !/^#[0-9a-f]{6}$/iu.test(query.color)) throw new Error('Choose a six-digit hex color.')
    const groupBy = query.type === 'metric' || !query.dimension ? [] : [query.dimension]
    const metric = { ...query.metric, name: groupBy[0]?.column === query.metric.name ? 'Metric value' : query.metric.name }
    const data = queryTable(sourceData(resource.source), {
      groupBy, metrics: [metric], filters: query.filters,
      sort: groupBy.map(dimension => ({ column: dimension.column, direction: 'asc' })),
    })
    if (data.rows.length > 500) throw new Error('This chart has more than 500 points. Group or filter the data.')
    const result = { points: data.rows.map(row => ({ label: groupBy.length ? row[0] : null, value: row.at(-1) as number | null })) }
    charts.set(resource.id, result)
    return result
  }

  function verify(resource: Resource): void {
    if (resource.kind === 'chart') chart(resource)
    else table(resource.id)
  }

  return { table, chart, sourceData, verify }
}
