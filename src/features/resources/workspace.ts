import { createEvaluator } from './evaluate'
import { resourceClosure } from './replay'
import { EMPTY_BOARD, type Board, type SavedResource } from './types'

const STORAGE_KEY = 'noodo.workspace.v1'

export function loadWorkspace(): { saved: SavedResource[]; error?: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { saved: [] }
    const entries: SavedResource[] = JSON.parse(raw)
    if (!Array.isArray(entries)) throw new Error('Invalid workspace.')
    for (const entry of entries) {
      if (!entry || typeof entry.root !== 'string' || typeof entry.savedAt !== 'number' ||
        typeof entry.items !== 'object' || !entry.items || !Object.hasOwn(entry.items, entry.root)) throw new Error('Invalid workspace.')
      const items = resourceClosure(entry.items, entry.root)
      createEvaluator(items).verify(items[entry.root])
    }
    return { saved: entries }
  } catch {
    return { saved: [], error: 'Saved resources could not be read in this browser.' }
  }
}

export function saveResource(board: Board, root: string): SavedResource[] {
  const current = loadWorkspace()
  if (current.error) throw new Error(current.error)
  const snapshot = resourceClosure(board.items, root)
  const saved = [{ root, items: snapshot, savedAt: Date.now() }, ...current.saved.filter(entry => entry.root !== root)]
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  } catch {
    throw new Error('This browser could not save the resource. Its storage may be full or unavailable.')
  }
  return saved
}

export function openSavedResource(entry: SavedResource): Board {
  return { ...EMPTY_BOARD, items: entry.items, inputs: Object.keys(entry.items) }
}

export function attachSavedResource(board: Board, entry: SavedResource): Board {
  if (Object.hasOwn(board.items, entry.root)) return board
  const chain = resourceClosure({ ...entry.items, ...board.items }, entry.root)
  createEvaluator(chain).verify(chain[entry.root])
  const added = Object.keys(chain).filter(id => !Object.hasOwn(board.items, id))
  return { ...board, items: { ...board.items, ...chain }, inputs: [...board.inputs, ...added] }
}
