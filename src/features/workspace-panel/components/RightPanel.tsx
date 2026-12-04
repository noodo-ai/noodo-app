import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { createEvaluator } from '../../resources/evaluate'
import { summary } from '../../resources/presentation'
import { resourceLabel, type Board, type Resource } from '../../resources/types'
import { ResourcePreview, type ResourcePreviewActions } from '../../resources/components/ResourcePreview'
import { ResourceIcon, type ResourceActions } from '../../resources/components/ResourceResults'

export function RightPanel({ open, conversationId, board, evaluator, selected, resourceActions, previewActions, onBack, library }: {
  open: boolean
  conversationId: string | null
  board: Board
  evaluator: ReturnType<typeof createEvaluator>
  selected?: Resource
  resourceActions: ResourceActions
  previewActions: ResourcePreviewActions
  onBack: () => void
  library?: ReactNode
}) {
  const items = Object.values(board.items)
  const input = new Set(board.inputs)
  const sections = [
    { name: 'Inputs', items: items.filter(item => input.has(item.id)), empty: 'No inputs yet.' },
    { name: 'Outputs', items: items.filter(item => !input.has(item.id)), empty: 'No outputs yet.' },
  ]
  return (
    <aside id="workspace-right-panel" className="right-panel" aria-label="Resources"
      aria-hidden={!open} inert={!open}>
      {library && !selected ? library : <div key={conversationId} className="resource-panel-content">
        {selected ? <>
          <div className="resource-panel-top">
            <button type="button" className="text-action resource-back" onClick={onBack}>
              <ArrowLeft size={15} aria-hidden="true" /> Resources
            </button>
            <div className="resource-actions">
              <button type="button" disabled={resourceActions.busy} onClick={() => resourceActions.reference(selected.id)}>Use in chat</button>
              <button type="button" onClick={() => resourceActions.save(selected.id)}>Save to Resources</button>
            </div>
          </div>
          <ResourcePreview key={selected.id} board={board} resource={selected} evaluator={evaluator} actions={previewActions} />
        </> : <>
          <h2>Resources</h2>
          {sections.map(section => <section className="resource-panel-group" key={section.name}>
            <h3>{section.name}</h3>
            {section.items.length ? <ul>{section.items.map(item => (
              <li key={item.id}><button type="button" className="resource-list-item" onClick={() => resourceActions.preview(item.id)}>
                <ResourceIcon resource={item} /><span>
                  <strong>{item.name}</strong>
                  <small>{resourceLabel(item)} · {summary(item, item.kind === 'chart' ? undefined : evaluator.table(item.id))}</small>
                </span>
              </button></li>
            ))}</ul> : <p className="resource-note">{section.empty}</p>}
          </section>)}
        </>}
      </div>}
    </aside>
  )
}
