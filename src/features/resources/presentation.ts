import type { Dimension, Filter, Metric, Resource, TableData, TableQuery } from './types'

export function metricText({ aggregate, column }: Metric): string {
  switch (aggregate) {
    case 'count_rows': return 'Count rows'
    case 'count': return `Count non-empty ${column}`
    case 'count_distinct': return `Count distinct non-empty ${column}`
    default: return `${{ sum: 'Sum', average: 'Average', min: 'Minimum', max: 'Maximum' }[aggregate]} of ${column}`
  }
}

export function dimensionText(dimension: Dimension): string {
  const bucket = dimension.bucket
  if (!bucket) return dimension.column
  return `${dimension.column} by ${bucket}${bucket === 'week' ? ' (Monday, UTC)' : ' (UTC)'}`
}

export function filterText(filter: Filter): string {
  const operator = {
    eq: '=', neq: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤', contains: 'contains',
    is_empty: 'is empty', is_not_empty: 'is not empty',
  }[filter.operator]
  return `${filter.column} ${operator}${filter.value == null ? '' : ' ' + JSON.stringify(filter.value)}`
}

export function tableRules(query: TableQuery): { label: string; value: string }[] {
  const rules = []
  if (query.calculations?.length) {
    const operand = (item: typeof query.calculations[number]['left']) => 'column' in item ? item.column : String(item.number)
    const symbol = { add: '+', subtract: '−', multiply: '×', divide: '÷' }
    rules.push({ label: 'Formulas', value: query.calculations.map(rule =>
      `${rule.name} = ${operand(rule.left)} ${symbol[rule.operator]} ${operand(rule.right)}${rule.operator === 'divide' ? ' (empty when dividing by zero)' : ''}`).join(' · ') })
  }
  if (query.filters?.length) rules.push({ label: 'Filters', value: query.filters.map(filterText).join(' and ') })
  if (query.groupBy?.length) rules.push({ label: 'Grouped by', value: query.groupBy.map(dimensionText).join(' · ') })
  if (query.metrics?.length) rules.push({ label: 'Metrics', value: query.metrics.map(metric => `${metric.name} · ${metricText(metric)}`).join(' / ') })
  if (query.select?.length) rules.push({ label: 'Columns', value: query.select.join(', ') })
  if (query.sort?.length) rules.push({ label: 'Sort', value: query.sort.map(rule => `${rule.column} ${rule.direction}`).join(', ') })
  return rules
}

export function summary(resource: Resource, table?: TableData): string {
  if (resource.kind === 'chart') return `${{ line: 'Line chart', bar: 'Bar chart', metric: 'Metric card' }[resource.query.type]}`
  return table ? `${table.rows.length.toLocaleString('en')} ${table.rows.length === 1 ? 'row' : 'rows'} · ${table.columns.length} ${table.columns.length === 1 ? 'column' : 'columns'}` : ''
}
