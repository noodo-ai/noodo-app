import type { Cell, ColumnType, CsvResource, TableData } from './types'

export const MAX_ROWS = 100_000
export const MAX_COLUMNS = 100
export const MAX_CELLS = 500_000
const MAX_BYTES = 5 * 1024 * 1024
const NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/iu
const DATE_PATTERN = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}):(\d{2})(\.\d{1,9})?(Z|[+-]\d{2}:?\d{2})?)?$/u

export function parseDate(value: string): string | null {
  const match = DATE_PATTERN.exec(value)
  if (!match) return null
  const [, day, hour, minute, second, fraction, zone] = match
  const calendar = new Date(day)
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== day) return null
  if (hour === undefined) return day
  if (+hour > 23 || +minute > 59 || +second > 59) return null
  const timestamp = new Date(`${day}T${hour}:${minute}:${second}${fraction ?? ''}${zone ?? 'Z'}`)
  return Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : null
}

export function parseCell(cell: Cell, type: ColumnType): Cell {
  if (cell === null || cell === '') return null
  const value = String(cell)
  if (type === 'text') return value
  const trimmed = value.trim()
  if (!trimmed) return null
  if (type === 'number' && NUMBER_PATTERN.test(trimmed)) {
    const number = Number(trimmed)
    if (Number.isFinite(number) && Math.abs(number) <= Number.MAX_SAFE_INTEGER &&
      (number !== 0 || !/[1-9]/u.test(trimmed.split(/e/iu)[0]))) return number
  }
  if (type === 'date') {
    const date = parseDate(trimmed)
    if (date) return date
  }
  if (type === 'boolean' && /^(?:true|false)$/iu.test(trimmed)) return trimmed.toLowerCase() === 'true'
  throw new Error(`“${value.slice(0, 60)}” is not a valid ${type}.`)
}

function inferType(name: string, values: string[]): ColumnType {
  const words = name.replace(/([a-z\d])([A-Z])/gu, '$1 $2').toLowerCase()
  if (/(?:^|[^a-z])(?:id|ids|sku|upc|ean|code|zip|postal|identifier)(?:[^a-z]|$)|(?:order|account|invoice|product|customer|phone|tracking|serial|item)[ _-]*(?:id|number|no|num|#)(?:[^a-z]|$)|编号|编码|邮编|订单号|货号/iu.test(words)) return 'text'
  const present = values.map(value => value.trim()).filter(Boolean)
  if (!present.length) return 'text'
  if (present.every(value => /^(?:true|false)$/iu.test(value))) return 'boolean'
  if (present.every(value => parseDate(value))) return 'date'
  if (present.every(value => NUMBER_PATTERN.test(value) && !/^[+-]?0\d/u.test(value))) {
    try {
      present.forEach(value => parseCell(value, 'number'))
      return 'number'
    } catch { return 'text' }
  }
  return 'text'
}

export function parseCsv(text: string): Pick<CsvResource, 'columns' | 'raw'> {
  const input = text.replace(/^\uFEFF/u, '')
  if (!input || input.includes('\0')) throw new Error('Choose a non-empty UTF-8 CSV file.')
  const records: string[][] = []
  let row: string[] = []
  let field = ''
  let state: 'plain' | 'quoted' | 'closed' = 'plain'
  let started = false
  const endField = () => {
    row.push(field)
    if (row.length > MAX_COLUMNS) throw new Error(`CSV files can have up to ${MAX_COLUMNS} columns.`)
    field = ''
    state = 'plain'
  }
  const endRow = () => {
    endField()
    if (records.length && row.length !== records[0].length) {
      throw new Error(`CSV record ${records.length + 1} has ${row.length} fields. Expected ${records[0].length}.`)
    }
    if (records.length > MAX_ROWS || records.length * row.length > MAX_CELLS) throw new Error('This CSV exceeds the row or cell limit.')
    records.push(row)
    row = []
    started = false
  }
  for (let i = 0; i < input.length; i++) {
    const char = input[i]
    started = true
    if (state === 'quoted') {
      if (char === '"' && input[i + 1] === '"') {
        field += '"'
        i++
      } else if (char === '"') state = 'closed'
      else field += char
    } else if (char === ',') {
      endField()
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++
      endRow()
    } else if (char === '"' && state === 'plain' && !field) {
      state = 'quoted'
    } else if (state === 'closed' || char === '"') {
      throw new Error(`CSV record ${records.length + 1} has invalid quoting.`)
    } else {
      field += char
    }
  }
  if (state === 'quoted') throw new Error(`CSV record ${records.length + 1} has an unclosed quote.`)
  if (started) endRow()
  const [header, ...raw] = records
  const names = header.map(name => name.trim())
  if (names.some(name => !name || name.length > 120) || new Set(names).size !== names.length) {
    throw new Error('CSV headers must be unique, non-empty, and at most 120 characters.')
  }
  return { columns: names.map((name, index) => ({ name, type: inferType(name, raw.map(row => row[index])) })), raw }
}

export async function readCsv(file: File): Promise<CsvResource> {
  if (file.size > MAX_BYTES) throw new Error('Choose a CSV file up to 5 MB.')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch {
    throw new Error('Choose a readable UTF-8 CSV file.')
  }
  return { id: crypto.randomUUID(), name: file.name.slice(0, 140), kind: 'csv', updatedAt: Date.now(), ...parseCsv(text) }
}

export function exportCsv({ columns, rows }: TableData): string {
  const escape = (value: Cell) => {
    const text = value === null ? '' : String(value)
    return /[",\r\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  return [columns.map(column => escape(column.name)).join(','), ...rows.map(row => row.map(escape).join(','))].join('\r\n') + '\r\n'
}

export function downloadCsv(name: string, data: TableData): void {
  const blob = new Blob([exportCsv(data)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name.replace(/\.csv$/iu, '') + '.csv'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
