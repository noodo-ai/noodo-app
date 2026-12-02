import { useLayoutEffect, useRef, useState } from 'react'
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

interface ChartViewProps {
  data: ChartData
  query: ChartQuery
  title: string
  mini?: boolean
  expanded?: boolean
}

export function ChartView({ data, query, title, mini, expanded }: ChartViewProps) {
  const { points } = data
  if (query.type === 'metric') {
    return <div className="resource-metric" aria-label={title}>{chartNumber(points[0]?.value ?? null, query.format)}</div>
  }
  if (!points.some(point => point.value !== null)) return <p className="resource-note">No values to plot.</p>

  return <ChartPlot data={data} query={query} title={title} mini={mini} expanded={expanded} />
}

function ChartPlot({ data: { points }, query, title, mini = false, expanded = false }: ChartViewProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [viewportWidth, setViewportWidth] = useState(0)
  useLayoutEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const measure = () => setViewportWidth(viewport.clientWidth)
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(viewport)
    return () => observer?.disconnect()
  }, [mini])

  const height = mini ? 58 : expanded ? 280 : 205
  const xStart = mini ? 4 : 66
  const xEnd = mini ? 4 : 18
  const yStart = mini ? 5 : 14
  const minPointWidth = 80
  const width = mini ? 280 : Math.max(viewportWidth, xStart + xEnd + minPointWidth * points.length)
  const plotWidth = width - xStart - xEnd
  const plotHeight = height - yStart - (mini ? 4 : 10)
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
    <div ref={mini ? undefined : viewportRef}
      className={`resource-chart${mini ? ' resource-chart-mini' : ''}${expanded ? ' resource-chart-expanded' : ''}`}
      role={mini ? undefined : 'region'} tabIndex={mini ? undefined : 0}
      aria-label={mini ? undefined : `${title} chart`}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}
        role={mini ? undefined : 'img'} aria-hidden={mini || undefined} aria-label={mini ? undefined : title}>
        {!mini && ticks.map(tick => <g key={tick}>
          <line className="chart-axis" x1={xStart} x2={width - xEnd} y1={y(tick)} y2={y(tick)} />
          <text className="chart-label" x={xStart - 6} y={y(tick) + 4} textAnchor="end">{chartNumber(tick, query.format)}</text>
        </g>)}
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
      {!mini && <div className="chart-x-axis"
        style={{ width, paddingInline: `${xStart}px ${xEnd}px`, gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
        {points.map((point, index) => {
          const label = String(point.label ?? 'Empty')
          return <span key={index} title={label}>{label}</span>
        })}
      </div>}
    </div>
  )
}
