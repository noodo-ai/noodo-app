import type { Resource, SavedResource } from './types'

export type ResourceSubtype = 'csv' | 'manual' | 'derived' | 'bar' | 'line' | 'metric'

export interface FilterOption<T = string> {
  id: T
  label: string
}

export interface ResourceTypeGroup {
  label: string
  options: FilterOption<ResourceSubtype>[]
}

export const RESOURCE_TYPES: ResourceTypeGroup[] = [
  { label: 'Data files', options: [{ id: 'csv', label: 'CSV' }] },
  { label: 'Tables', options: [{ id: 'manual', label: 'Manual' }, { id: 'derived', label: 'Derived' }] },
  { label: 'Charts', options: [{ id: 'bar', label: 'Bar' }, { id: 'line', label: 'Line' }, { id: 'metric', label: 'Metric' }] },
]

export function resourceSubtype(resource: Resource): ResourceSubtype {
  switch (resource.kind) {
    case 'chart': return resource.query.type
    case 'table': return resource.mode
    case 'csv': return 'csv'
  }
}

export function sourceChatOption(entry: SavedResource): FilterOption {
  if (entry.sourceChat === undefined) return { id: 'unknown', label: 'Unknown source' }
  if (entry.sourceChat === null) return { id: 'draft', label: 'New chat' }
  return { id: entry.sourceChat.id, label: entry.sourceChat.title || 'Untitled chat' }
}
