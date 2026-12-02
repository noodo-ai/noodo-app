import { createEvaluator } from './evaluate'
import { resourceClosure } from './replay'
import { EMPTY_BOARD, type Board, type SavedResource } from './types'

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
