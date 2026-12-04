import { ChartNoAxesColumnIncreasing, FileSpreadsheet, Table2 } from 'lucide-react'
import type { ChatTurn } from '../../assistant/types'
import type { createEvaluator } from '../evaluate'
import { summary } from '../presentation'
import { resourceLabel, type Board, type Resource } from '../types'
import { ChartView } from './ChartView'

export interface ResourceActions {
  preview: (id: string) => void
  reference: (id: string) => void
  save: (id: string) => void
  busy?: boolean
}

export function ResourceIcon({ resource }: { resource: Resource }) {
  const Icon = resource.kind === 'csv' ? FileSpreadsheet : resource.kind === 'chart' ? ChartNoAxesColumnIncreasing : Table2
  return <Icon size={17} strokeWidth={1.65} aria-hidden="true" />
}

export function ResourceResults({ turn, board, evaluator, actions, onDecide }: {
  turn: ChatTurn
  board: Board
  evaluator: ReturnType<typeof createEvaluator>
  actions: ResourceActions
  onDecide: (turnId: string, apply: boolean) => void
}) {
  return (
    <>
      {!!turn.resources?.created.length && <div className="resource-results" aria-label="Results">
        {turn.resources.created.map(id => {
          const resource = board.items[id]
          if (!resource) return null
          const table = resource.kind !== 'chart' ? evaluator.table(id) : undefined
          return (
            <article key={id} className="resource-result" aria-label={resource.name}>
              <div className="resource-result-title"><ResourceIcon resource={resource} /><div>
                <h4>{resource.name}</h4><p>{resource.kind !== 'chart' && `${resourceLabel(resource)} · `}{summary(resource, table)}</p>
              </div></div>
              {resource.kind === 'chart' && <ChartView data={evaluator.chart(resource)} query={resource.query} title={resource.name} mini />}
              <div className="resource-actions">
                <button type="button" onClick={() => actions.preview(id)}>Preview</button>
                <button type="button" disabled={actions.busy} onClick={() => actions.reference(id)}>Use in chat</button>
                <button type="button" onClick={() => actions.save(id)}>Save to Resources</button>
              </div>
            </article>
          )
        })}
      </div>}
      {!!turn.resources?.changes.length && <ul className="resource-changes" aria-label="Resource changes">
        {turn.resources.changes.map(({ id, description }, index) => board.items[id] && <li key={`${id}-${index}`}>
          <button type="button" className="text-action" onClick={() => actions.preview(id)}>{board.items[id].name}</button>
          <span>{description}</span>
        </li>)}
      </ul>}
      {turn.proposal && <div className="resource-result resource-approval">
        <h4>Review changes</h4>
        <ul>{turn.proposal.result.impacts.map((impact, index) => <li key={index}>{impact}</li>)}</ul>
        <div className="resource-actions">
          <button type="button" onClick={() => onDecide(turn.id, true)}>Apply changes</button>
          <button type="button" onClick={() => onDecide(turn.id, false)}>Dismiss</button>
        </div>
      </div>}
      {turn.resourceStatus && <p role="status" className="resource-note">{turn.resourceStatus}</p>}
    </>
  )
}
