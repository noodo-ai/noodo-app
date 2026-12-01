import { useState } from 'react'
import { Download, Maximize2, RotateCcw } from 'lucide-react'
import { downloadCsv } from '../csv'
import { createEvaluator } from '../evaluate'
import type { ManualChange } from '../operations'
import { dimensionText, filterText, metricText, summary, tableRules } from '../presentation'
import { getSource, type Board, type Resource } from '../types'
import { chartNumber, ChartView } from './ChartView'
import { DataTable } from './DataTable'
import { ReplayForm, type ReplayRequest } from './ReplayForm'

export interface ResourcePreviewActions {
  onChange?: (id: string, change: ManualChange) => string | undefined
  onReplay?: (id: string, request: ReplayRequest) => string | undefined
  onSource?: (id: string) => void
  onExpand?: () => void
}

export function ResourcePreview({ board, resource, evaluator, expanded = false, actions }: {
  board: Board
  resource: Resource
  evaluator: ReturnType<typeof createEvaluator>
  expanded?: boolean
  actions: ResourcePreviewActions
}) {
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()
  const source = getSource(resource)
  const table = resource.kind === 'chart' ? undefined : evaluator.table(resource.id)
  const chart = resource.kind === 'chart' ? evaluator.chart(resource) : undefined
  const rules = resource.kind === 'chart' ? [
    ...(resource.query.dimension && resource.query.type !== 'metric'
      ? [{ label: 'Dimension', value: dimensionText(resource.query.dimension) }] : []),
    { label: 'Metric', value: `${resource.query.metric.name} · ${metricText(resource.query.metric)}` },
    { label: 'Format', value: { number: 'Number', usd: 'USD', cny: 'CNY', percent: 'Percent' }[resource.query.format ?? 'number'] },
    ...(resource.query.filters?.length ? [{ label: 'Chart filters', value: resource.query.filters.map(filterText).join(' and ') }] : []),
  ] : resource.kind === 'csv' ? []
    : tableRules(resource.mode === 'derived' ? resource.query : { calculations: resource.calculations })
  if (source?.fields) rules.push({ label: 'Source mapping', value: source.fields.map(field =>
    `${field.column.name} ← ${field.from}`).join(' · ') })

  const announce = (error: string | undefined, success?: string) => {
    setNotice(error ? { text: error, error: true } : success ? { text: success, error: false } : undefined)
    return !error
  }
  return (
    <div className="resource-preview">
      <header className={expanded && table ? 'resource-preview-heading resource-preview-table-heading' : 'resource-preview-heading'}>
        <div><h3>{resource.name}</h3><p>{summary(resource, table)}</p></div>
        <div className="resource-actions">
          {actions.onExpand && <button type="button" onClick={actions.onExpand}><Maximize2 size={14} aria-hidden="true" /> Expand</button>}
          {actions.onChange && board.history[resource.id]?.length > 0 && <button type="button"
            onClick={() => announce(actions.onChange?.(resource.id, { type: 'undo' }), 'Previous version restored.')}>
            <RotateCcw size={14} aria-hidden="true" /> Undo
          </button>}
          {expanded && table && <button type="button" onClick={() => downloadCsv(resource.name, {
            columns: table.columns,
            rows: resource.kind === 'csv' ? resource.raw : table.rows,
          })}><Download size={14} aria-hidden="true" /> Export CSV</button>}
        </div>
      </header>
      {notice && <p className="resource-note" role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      {(source || rules.length > 0) && <dl className="resource-rules">
        {source && <div><dt>Source</dt><dd>{actions.onSource ? (
          <button type="button" className="text-action" onClick={() => actions.onSource?.(source.id)}>{board.items[source.id]?.name}</button>
        ) : board.items[source.id]?.name}</dd></div>}
        {rules.map(rule => <div key={rule.label}><dt>{rule.label}</dt><dd>{rule.value}</dd></div>)}
      </dl>}
      {table && <DataTable data={table} resource={resource} expanded={expanded}
        onChange={actions.onChange ? change => announce(actions.onChange?.(resource.id, change)) : undefined} />}
      {chart && resource.kind === 'chart' && (
        <>
          <ChartView data={chart} query={resource.query} title={resource.name} expanded={expanded} />
          {chart.points.length > 0 && resource.query.type !== 'metric' && <details className="chart-values">
            <summary>Chart values</summary>
            <div className="data-table-scroll" tabIndex={0} aria-label={`${resource.name} values`}>
              <table className="data-table"><thead><tr>
                <th scope="col">{resource.query.dimension?.column}</th><th scope="col">{resource.query.metric.name}</th>
              </tr></thead><tbody>
                {chart.points.map((point, index) => <tr key={index}>
                  <th scope="row">{String(point.label ?? 'Empty')}</th><td>{chartNumber(point.value, resource.query.format)}</td>
                </tr>)}
              </tbody></table>
            </div>
          </details>}
        </>
      )}
      {source && actions.onReplay && <ReplayForm id={resource.id} board={board}
        onRun={request => announce(actions.onReplay?.(resource.id, request), 'Calculation refreshed.')} />}
    </div>
  )
}
