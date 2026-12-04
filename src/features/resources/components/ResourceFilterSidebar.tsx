import { ChevronDown, ChevronRight } from 'lucide-react'
import { useId, useState, type ReactNode, type Ref } from 'react'
import { RESOURCE_TYPES, type ResourceTypeGroup } from '../libraryFilters'
import type { LibraryFilters } from '../hooks/useLibraryFilters'

function FilterSection({ label, count, defaultOpen = false, children }: {
  label: string
  count: number
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <section className="resource-filter-section">
      <h3>
        <button type="button" className="resource-filter-disclosure" aria-expanded={open} aria-controls={id}
          aria-label={count ? `${label}, ${count} selected` : label}
          onClick={() => setOpen(!open)}>
          <Chevron size={15} aria-hidden="true" />
          <span>{label}</span>
          {count > 0 && <span className="resource-filter-count" aria-hidden="true">{count}</span>}
        </button>
      </h3>
      <div id={id} hidden={!open}>{children}</div>
    </section>
  )
}

function FilterCheckbox({ label, checked, mixed = false, onChange }: {
  label: string
  checked: boolean
  mixed?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="resource-filter-checkbox" title={label}>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.currentTarget.checked)}
        ref={input => { if (input) input.indeterminate = mixed }} />
      <span>{label}</span>
    </label>
  )
}

function TypeGroup({ group, filters }: { group: ResourceTypeGroup; filters: LibraryFilters }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const selected = group.options.filter(option => filters.types.has(option.id)).length
  const Chevron = open ? ChevronDown : ChevronRight

  return (
    <div>
      <div className="resource-filter-type-row">
        <FilterCheckbox label={group.options.length === 1 ? `${group.label} · ${group.options[0].label}` : group.label}
          checked={selected === group.options.length} mixed={selected > 0 && selected < group.options.length}
          onChange={checked => filters.setTypes(group.options.map(option => option.id), checked)} />
        {group.options.length > 1 && (
          <button type="button" className="resource-filter-chevron" aria-expanded={open} aria-controls={id}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${group.label.toLowerCase()}`} onClick={() => setOpen(!open)}>
            <Chevron size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      {group.options.length > 1 && (
        <div id={id} className="resource-filter-subtypes" hidden={!open}>
          {group.options.map(option => (
            <FilterCheckbox key={option.id} label={option.label} checked={filters.types.has(option.id)}
              onChange={checked => filters.setTypes([option.id], checked)} />
          ))}
        </div>
      )}
    </div>
  )
}

export function ResourceFilterSidebar({ filters, headingRef, onDone }: {
  filters: LibraryFilters
  headingRef: Ref<HTMLHeadingElement>
  onDone?: () => void
}) {
  const [search, setSearch] = useState('')
  const headingId = useId()
  const showSearch = filters.sourceOptions.length > 6 || !!search
  const matches = filters.sourceOptions.filter(option => option.label.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <section className="resource-filter-sidebar" aria-labelledby={headingId}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !onDone) return
        event.preventDefault()
        onDone()
      }}>
      <div className="resource-filter-sidebar-header">
        <h2 id={headingId} tabIndex={-1} ref={headingRef}>Resource filters</h2>
        {onDone && <button className="resource-filter-done" type="button" onClick={onDone}>Done</button>}
      </div>
      <FilterSection label="Type" count={filters.types.size} defaultOpen>
        {RESOURCE_TYPES.map(group => <TypeGroup key={group.label} group={group} filters={filters} />)}
      </FilterSection>
      <FilterSection label="Source chat" count={filters.sourceIds.size}>
        {showSearch && <input type="search" className="resource-filter-search" aria-label="Search source chats"
          placeholder="Search chats" value={search} onChange={event => setSearch(event.currentTarget.value)} />}
        {matches.map(option => (
          <FilterCheckbox key={option.id} label={option.label} checked={filters.sourceIds.has(option.id)}
            onChange={checked => filters.setSource(option, checked)} />
        ))}
        {!matches.length && <p className="resource-filter-empty">
          {filters.sourceOptions.length ? 'No matching chats.' : 'Sources appear as you save resources.'}
        </p>}
      </FilterSection>
    </section>
  )
}
