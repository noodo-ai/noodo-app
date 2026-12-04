import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { createEvaluator } from '../evaluate'
import { changeResource, errorText, type ManualChange } from '../operations'
import { openSavedResource, snapshotResource } from '../workspace'
import type { AccountData } from '../../account/data'
import type { Board, SavedResource } from '../types'

export function useResourceViews(
  board: Board, chatId: string | null, setBoard: (board: Board) => void,
  setData: Dispatch<SetStateAction<AccountData>>,
) {
  const [panelSelections, setPanelSelections] = useState<Record<string, string>>({})
  const [expanded, setExpanded] = useState<string>()
  const [savedPreview, setSavedPreview] = useState<{ entry: SavedResource; id: string }>()
  const [notice, setNotice] = useState<{ id: string; message: string; error: boolean }>()
  const evaluator = useMemo(() => createEvaluator(board.items), [board.items])
  const key = chatId ?? 'draft'

  const select = (id: string) => setPanelSelections(selections => ({ ...selections, [key]: id }))
  const save = (id: string, accountReady: boolean, sourceChat: SavedResource['sourceChat']): boolean => {
    try {
      const snapshot = { ...snapshotResource(board, id), sourceChat }
      setData(current => ({ ...current, saved: [snapshot, ...current.saved.filter(entry => entry.root !== id)] }))
      if (accountReady) setNotice({ id: crypto.randomUUID(), message: `Added ${board.items[id].name} to Resources.`, error: false })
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
  const savedBoard = savedPreview ? openSavedResource(savedPreview.entry) : undefined
  const savedEvaluator = useMemo(() => savedPreview ? createEvaluator(savedPreview.entry.items) : undefined, [savedPreview])
  return {
    evaluator, selected: board.items[panelSelections[key]], select,
    expanded: expanded ? board.items[expanded] : undefined,
    expand: setExpanded,
    clearDraftPreview: () => setPanelSelections(selections => ({ ...selections, draft: '' })),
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
    save, removeSaved, change, notice,
    report: (message: string) => setNotice({ id: crypto.randomUUID(), message, error: true }),
    savedBoard, savedEvaluator,
    savedResource: savedBoard && savedPreview ? savedBoard.items[savedPreview.id] : undefined,
    openSaved: (entry: SavedResource) => setSavedPreview({ entry, id: entry.root }),
    chooseSavedSource: (id: string) => setSavedPreview(current => current ? { ...current, id } : undefined),
    closeSaved: () => setSavedPreview(undefined),
  }
}
