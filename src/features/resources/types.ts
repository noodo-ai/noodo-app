export type Cell = string | number | boolean | null
export type ColumnType = 'text' | 'number' | 'date' | 'boolean'
export interface Column { name: string; type: ColumnType }
export interface TableData { columns: Column[]; rows: Cell[][] }

export interface Filter {
  column: string
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'is_empty' | 'is_not_empty'
  value?: Cell
}
export type Operand = { column: string } | { number: number }
export interface Calculation {
  name: string
  operator: 'add' | 'subtract' | 'multiply' | 'divide'
  left: Operand
  right: Operand
}
export interface Dimension { column: string; bucket?: 'day' | 'week' | 'month' }
export type Aggregate = 'count_rows' | 'count' | 'count_distinct' | 'sum' | 'average' | 'min' | 'max'
export interface Metric { name: string; aggregate: Aggregate; column?: string }
export interface TableQuery {
  select?: string[]
  filters?: Filter[]
  calculations?: Calculation[]
  groupBy?: Dimension[]
  metrics?: Metric[]
  sort?: { column: string; direction: 'asc' | 'desc' }[]
}
export interface ChartQuery {
  type: 'bar' | 'line' | 'metric'
  dimension?: Dimension | null
  metric: Metric
  filters?: Filter[]
  color?: string
  format?: 'number' | 'usd' | 'cny' | 'percent'
}
export interface Source { id: string; fields?: { column: Column; from: string }[] }

interface ResourceIdentity { id: string; name: string; updatedAt: number }
export interface CsvResource extends ResourceIdentity {
  kind: 'csv'
  columns: Column[]
  raw: string[][]
}
export interface ManualTable extends ResourceIdentity {
  kind: 'table'
  mode: 'manual'
  columns: Column[]
  rows: Cell[][]
  calculations: Calculation[]
}
export interface DerivedTable extends ResourceIdentity {
  kind: 'table'
  mode: 'derived'
  source: Source
  query: TableQuery
}
export interface ChartResource extends ResourceIdentity {
  kind: 'chart'
  source: Source
  query: ChartQuery
}
export type Resource = CsvResource | ManualTable | DerivedTable | ChartResource
export interface Board {
  items: Record<string, Resource>
  inputs: string[]
  history: Record<string, Resource[]>
}
export interface SavedResource {
  root: string
  items: Record<string, Resource>
  savedAt: number
  sourceChat?: { id: string; title: string } | null
}

export type Operation =
  | { op: 'create_table'; key: string; name: string; columns: Column[] }
  | { op: 'derive_table'; key: string; name: string; source: string; query: TableQuery }
  | { op: 'create_chart'; key: string; name: string; source: string; query: ChartQuery }
  | { op: 'update_table'; target: string; name?: string; query?: TableQuery }
  | { op: 'update_chart'; target: string; name?: string; source?: string; query?: Partial<ChartQuery> }
  | { op: 'edit_table'; target: string; name?: string; addColumns?: Column[]; dropColumns?: string[];
      columns?: { column: string; name?: string; type?: ColumnType }[]; calculations?: Calculation[];
      append?: Cell[][]; setCells?: { row: number; column: string; value: Cell }[]; replaceRows?: Cell[][] }
  | { op: 'replay'; target: string; source: string; mapping?: { column: string; from: string }[] }

export interface ResourceContextItem {
  id: string
  name: string
  kind: Resource['kind']
  mode?: ManualTable['mode'] | DerivedTable['mode']
  rowCount?: number
  columnCount?: number
  columns?: Column[]
  stats?: { column: string; nonEmpty: number; distinct: number; min?: number | string; max?: number | string }[]
  sample?: Cell[][]
  source?: { id: string; name: string }
  definition?: string
}
export interface ResourceContext {
  version: 1
  references: string[]
  items: ResourceContextItem[]
}
export interface OperationResult {
  board: Board
  created: string[]
  changes: { id: string; description: string }[]
  impacts: string[]
}

export const COLUMN_TYPES: ColumnType[] = ['text', 'number', 'date', 'boolean']
export const MAX_CONTEXT_ITEMS = 12
export const EMPTY_BOARD: Board = { items: {}, inputs: [], history: {} }

export function getSource(resource: Resource): Source | undefined {
  return resource.kind === 'chart' || (resource.kind === 'table' && resource.mode === 'derived') ? resource.source : undefined
}

export function resourceLabel(resource: Resource): string {
  return resource.kind === 'csv' ? 'CSV' : resource.kind === 'chart' ? 'Chart' : 'Table'
}
