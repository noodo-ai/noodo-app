import { useState } from 'react'
import { RESOURCE_TYPES, resourceSubtype, sourceChatOption, type FilterOption, type ResourceSubtype } from '../libraryFilters'
import type { SavedResource } from '../types'

interface Selection {
  scope: number
  types: ResourceSubtype[]
  sources: FilterOption[]
}

export function useLibraryFilters(saved: SavedResource[], scope: number) {
  const [selection, setSelection] = useState<Selection>({ scope, types: [], sources: [] })
  if (selection.scope !== scope) setSelection({ scope, types: [], sources: [] })
  const { types, sources } = selection

  const sourceOptions = new Map(sources.map(option => [option.id, option]))
  // Saved snapshots are newest first. Use the most recent title for each chat.
  const currentSources = new Map<string, FilterOption>()
  for (const entry of saved) {
    const option = sourceChatOption(entry)
    if (!currentSources.has(option.id)) currentSources.set(option.id, option)
  }
  const availableSources = new Map([...currentSources, ...sourceOptions])
  const selectedSourceIds = new Set(sourceOptions.keys())
  const selectedTypes = new Set(types)

  const setTypes = (ids: ResourceSubtype[], checked: boolean) => {
    setSelection(current => ({
      ...current,
      types: checked ? [...new Set([...current.types, ...ids])] : current.types.filter(id => !ids.includes(id)),
    }))
  }
  const setSource = (option: FilterOption, checked: boolean) => {
    setSelection(current => ({
      ...current,
      sources: checked ? [...current.sources.filter(source => source.id !== option.id), option]
        : current.sources.filter(source => source.id !== option.id),
    }))
  }

  const tags = RESOURCE_TYPES.flatMap(group => {
    const options = group.options.filter(option => selectedTypes.has(option.id))
    if (options.length > 1 && options.length === group.options.length) {
      return [{ id: group.label, label: group.label, remove: () => setTypes(options.map(option => option.id), false) }]
    }
    return options.map(({ id, label }) => ({ id, label: `${group.label} · ${label}`, remove: () => setTypes([id], false) }))
  })
  for (const source of sources) {
    tags.push({ id: source.id, label: `Chat · ${source.label}`, remove: () => setSource(source, false) })
  }

  return {
    types: selectedTypes,
    sourceIds: selectedSourceIds,
    sourceOptions: [...availableSources.values()],
    setTypes,
    setSource,
    tags,
    clear: () => setSelection({ scope, types: [], sources: [] }),
    matches: (entry: SavedResource) =>
      (!types.length || selectedTypes.has(resourceSubtype(entry.items[entry.root]))) &&
      (!sources.length || selectedSourceIds.has(sourceChatOption(entry).id)),
  }
}

export type LibraryFilters = ReturnType<typeof useLibraryFilters>
