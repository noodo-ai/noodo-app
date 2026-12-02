import { createEvaluator } from './evaluate'
import { resourceClosure } from './replay'
import { EMPTY_BOARD, type Board, type SavedResource } from './types'

const STORAGE_KEY = 'noodo.workspace.v1'

export function loadBrowserWorkspace(): { saved: SavedResource[]; error?: string } {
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

export function snapshotResource(board: Board, root: string): SavedResource {
  return { root, items: resourceClosure(board.items, root), savedAt: Date.now() }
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
