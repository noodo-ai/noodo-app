import { useMemo, useState } from 'react'
import { createEvaluator } from '../evaluate'
import { applyOperations, changeResource, errorText, type ManualChange } from '../operations'
import { loadWorkspace, openSavedResource, saveResource } from '../workspace'
import type { Board, SavedResource } from '../types'
import type { ReplayRequest } from '../components/ReplayForm'

export function useResourceViews(board: Board, chatId: string | null, setBoard: (board: Board) => void) {
  const [workspace, setWorkspace] = useState(loadWorkspace)
  const [panelSelections, setPanelSelections] = useState<Record<string, string>>({})
  const [expanded, setExpanded] = useState<string>()
  const [savedPreview, setSavedPreview] = useState<{ entry: SavedResource; id: string }>()
  const [notice, setNotice] = useState<{ id: string; message: string; error: boolean }>()
  const evaluator = useMemo(() => createEvaluator(board.items), [board.items])
  const key = chatId ?? 'draft'

  const select = (id: string) => setPanelSelections(selections => ({ ...selections, [key]: id }))
  const save = (id: string) => {
    try {
      setWorkspace({ saved: saveResource(board, id) })
      setNotice({ id: crypto.randomUUID(), message: `Saved ${board.items[id].name} to Workspace.`, error: false })
    } catch (error) {
      setNotice({ id: crypto.randomUUID(), message: errorText(error), error: true })
    }
  }
  const change = (id: string, action: ManualChange) => {
    try { setBoard(changeResource(board, id, action)) } catch (error) { return errorText(error) }
  }
  const replay = (id: string, { source, mapping }: ReplayRequest) => {
    try {
      setBoard(applyOperations(board, [{ op: 'replay', target: id, source, mapping }], [id, source]).board)
    } catch (error) { return errorText(error) }
  }
  const savedBoard = savedPreview ? openSavedResource(savedPreview.entry) : undefined
  const savedEvaluator = useMemo(() => savedPreview ? createEvaluator(savedPreview.entry.items) : undefined, [savedPreview])
  return {
    workspace, evaluator, selected: board.items[panelSelections[key]], select,
    expanded: expanded ? board.items[expanded] : undefined,
    expand: setExpanded,
    leaveDraft: (newId: string) => setPanelSelections(selections => {
      const { draft, ...rest } = selections
      return draft ? { ...rest, [newId]: draft } : selections
    }),
    save, change, replay, notice,
    report: (message: string) => setNotice({ id: crypto.randomUUID(), message, error: true }),
    savedBoard, savedEvaluator,
    savedResource: savedBoard && savedPreview ? savedBoard.items[savedPreview.id] : undefined,
    openSaved: (entry: SavedResource) => setSavedPreview({ entry, id: entry.root }),
    chooseSavedSource: (id: string) => setSavedPreview(current => current ? { ...current, id } : undefined),
    closeSaved: () => setSavedPreview(undefined),
  }
}
