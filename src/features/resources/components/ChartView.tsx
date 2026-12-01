import type { ChartData } from '../evaluate'
import type { ChartQuery } from '../types'

export function chartNumber(value: number | null, format: ChartQuery['format']): string {
  if (value === null) return '—'
  if (format === 'usd' || format === 'cny') return new Intl.NumberFormat('en', {
    style: 'currency', currency: format.toUpperCase(), maximumFractionDigits: 2,
  }).format(value)
  return new Intl.NumberFormat('en', {
    style: format === 'percent' ? 'percent' : 'decimal', maximumFractionDigits: 4,
  }).format(value)
}

export function ChartView({ data, query, title, mini = false, expanded = false }: {
  data: ChartData
  query: ChartQuery
  title: string
  mini?: boolean
  expanded?: boolean
}) {
  const { points } = data
  if (query.type === 'metric') {
    return <div className="resource-metric" aria-label={title}>{chartNumber(points[0]?.value ?? null, query.format)}</div>
  }
  if (!points.some(point => point.value !== null)) return <p className="resource-note">No values to plot.</p>

  const minimumPlotWidth = (expanded ? 8 : 4) * points.length + 110
  const width = mini ? 280 : Math.max(400, minimumPlotWidth)
  const height = mini ? 58 : 225
  const xStart = mini ? 4 : 66
  const yStart = mini ? 5 : 14
  const plotWidth = width - xStart - (mini ? 4 : 18)
  const plotHeight = height - yStart - (mini ? 4 : 30)
  const values = points.map(point => point.value).filter((value): value is number => value !== null)
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const step = plotWidth / points.length
  const x = (index: number) => xStart + step * (index + 0.5)
  const y = (value: number) => yStart + (high - value) * plotHeight / (high - low || 1)
  const ticks = [...new Set([low, low + (high - low) / 2, high])]
  const color = query.color ?? 'var(--chart-accent)'
  const series = points.reduce<{ index: number; value: number }[][]>((segments, point, index) => {
    if (point.value === null) {
      if (segments.at(-1)?.length) segments.push([])
    } else segments.at(-1)?.push({ index, value: point.value })
    return segments
  }, [[]])

  return (
    <div className={`resource-chart ${expanded ? 'resource-chart-expanded' : ''}`}>
      <svg viewBox={`0 0 ${width} ${height}`} role={mini ? undefined : 'img'}
        aria-hidden={mini || undefined} aria-label={mini ? undefined : title}
        style={expanded && minimumPlotWidth > 400 ? { minWidth: minimumPlotWidth } : undefined}>
        {!mini && ticks.map(tick => <g key={tick}>
          <line className="chart-axis" x1={xStart} x2={width - 12} y1={y(tick)} y2={y(tick)} />
          <text className="chart-label" x={xStart - 6} y={y(tick) + 4} textAnchor="end">{chartNumber(tick, query.format)}</text>
        </g>)}
        {!mini && points.map((point, index) => {
          if (index % Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotWidth / 86)))) !== 0) return null
          const label = String(point.label ?? 'Empty')
          return <text key={index} className="chart-label" x={x(index)} y={height - 8}
            textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}>{label.length > 13 ? label.slice(0, 12) + '…' : label}</text>
        })}
        {query.type === 'bar' ? points.map(({ label, value }, index) => value === null ? null :
          <rect key={index} fill={color} x={x(index) - Math.min(24, step * 0.33)} width={Math.min(48, step * 0.66)}
            y={Math.min(y(0), y(value))} height={Math.max(1, Math.abs(y(value) - y(0)))} rx={1}>
            {!mini && <title>{String(label ?? 'Empty')} · {chartNumber(value, query.format)}</title>}
          </rect>
        ) : series.map((segment, index) => <g key={index}>
          <polyline fill="none" stroke={color} strokeWidth={mini ? 2.4 : 2}
            strokeLinecap="round" strokeLinejoin="round" points={segment.map(point => `${x(point.index)},${y(point.value)}`).join(' ')} />
          {(!mini || segment.length === 1) && segment.map(point => <circle key={point.index} cx={x(point.index)}
            cy={y(point.value)} r={points.length > 50 ? 2 : 3} fill={color}>
            {!mini && <title>{String(points[point.index].label ?? 'Empty')} · {chartNumber(point.value, query.format)}</title>}
          </circle>)}
        </g>)}
      </svg>
    </div>
  )
}
