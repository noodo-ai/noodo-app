import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { createEvaluator } from '../evaluate'
import { applyOperations, changeResource, errorText, type ManualChange } from '../operations'
import { loadBrowserWorkspace, openSavedResource, snapshotResource } from '../workspace'
import type { AccountData } from '../../account/data'
import type { Board, SavedResource } from '../types'
import type { ReplayRequest } from '../components/ReplayForm'

export function useResourceViews(
  board: Board, chatId: string | null, setBoard: (board: Board) => void,
  saved: SavedResource[], setData: Dispatch<SetStateAction<AccountData>>,
) {
  const [legacy] = useState(loadBrowserWorkspace)
  const hasLegacy = legacy.saved.some(entry => !saved.some(item => item.root === entry.root))
  const importLegacy = () => {
    setData(current => ({
      ...current,
      saved: [...current.saved, ...legacy.saved.filter(entry => !current.saved.some(item => item.root === entry.root))],
    }))
  }
  const [panelSelections, setPanelSelections] = useState<Record<string, string>>({})
  const [expanded, setExpanded] = useState<string>()
  const [savedPreview, setSavedPreview] = useState<{ entry: SavedResource; id: string }>()
  const [notice, setNotice] = useState<{ id: string; message: string; error: boolean }>()
  const evaluator = useMemo(() => createEvaluator(board.items), [board.items])
  const key = chatId ?? 'draft'

  const select = (id: string) => setPanelSelections(selections => ({ ...selections, [key]: id }))
  const save = (id: string, accountReady: boolean): boolean => {
    try {
      const snapshot = snapshotResource(board, id)
      setData(current => ({ ...current, saved: [snapshot, ...current.saved.filter(entry => entry.root !== id)] }))
      if (accountReady) setNotice({ id: crypto.randomUUID(), message: `Added ${board.items[id].name} to Workspace.`, error: false })
      return true
    } catch (error) {
      setNotice({ id: crypto.randomUUID(), message: errorText(error), error: true })
      return false
    }
  }
  const removeSaved = (root: string) => {
    setData(current => ({ ...current, saved: current.saved.filter(entry => entry.root !== root) }))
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
    hasLegacy, importLegacy, legacyError: legacy.error, evaluator, selected: board.items[panelSelections[key]], select,
    expanded: expanded ? board.items[expanded] : undefined,
    expand: setExpanded,
    leaveDraft: (newId: string) => setPanelSelections(selections => {
      const { draft, ...rest } = selections
      return draft ? { ...rest, [newId]: draft } : selections
    }),
    resetChatViews: () => {
      setPanelSelections({})
      setExpanded(undefined)
      setSavedPreview(undefined)
      setNotice(undefined)
    },
    save, removeSaved, change, replay, notice,
    report: (message: string) => setNotice({ id: crypto.randomUUID(), message, error: true }),
    savedBoard, savedEvaluator,
    savedResource: savedBoard && savedPreview ? savedBoard.items[savedPreview.id] : undefined,
    openSaved: (entry: SavedResource) => setSavedPreview({ entry, id: entry.root }),
    chooseSavedSource: (id: string) => setSavedPreview(current => current ? { ...current, id } : undefined),
    closeSaved: () => setSavedPreview(undefined),
  }
}
