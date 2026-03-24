'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import type { Memory, MemoryType } from '@/lib/types'
import TypeChip, { typeColor } from '@/components/TypeChip'
import ConfidenceDots from '@/components/ConfidenceDots'
import EmptyState from '@/components/EmptyState'
import { MemoryCardSkeleton } from '@/components/Skeleton'
import { formatRelativeTime } from '@/lib/utils'
import { DOMAIN_ORDER, DOMAIN_LABEL, isDomain } from '@/lib/domains'

const INITIAL_LIMIT = 100
const PAGE_SIZE = 20

const TYPE_FILTERS: { label: string; value: MemoryType | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Decision', value: 'decision' },
  { label: 'Discovery', value: 'discovery' },
  { label: 'Bugfix', value: 'bugfix' },
  { label: 'Feature', value: 'feature' },
  { label: 'Change', value: 'change' },
  { label: 'Refactor', value: 'refactor' },
]

// Per-domain state: items shown so far + total on server + whether more are loading
type DomainState = {
  items: Memory[]
  total: number       // total on server for this domain
  loadedOffset: number // how many domain-specific items we've loaded (for cursor)
  loadingMore: boolean
}

function staleness(createdAt: string): { level: 0 | 1 | 2; days: number } {
  const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000)
  if (days > 180) return { level: 2, days }
  if (days > 60) return { level: 1, days }
  return { level: 0, days }
}

function repoGroups(items: Memory[]): [string, Memory[]][] {
  const map = new Map<string, Memory[]>()
  for (const m of items) {
    const key = m.repo ?? 'other'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(m)
  }
  // Sort: named repos alphabetically, 'other' last
  const sorted: [string, Memory[]][] = []
  const named = [...map.keys()].filter((k) => k !== 'other').sort()
  for (const k of named) sorted.push([k, map.get(k)!])
  if (map.has('other')) sorted.push(['other', map.get('other')!])
  return sorted
}

function domainKey(memory: Memory): string {
  const d = Array.isArray(memory.domain) && memory.domain.length > 0 ? memory.domain[0].toLowerCase() : 'other'
  return isDomain(d) ? d : 'other'
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function TimelinePage() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<MemoryType | 'all'>('all')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  // Grouped state: domain -> items shown + server totals
  const [domains, setDomains] = useState<Record<string, DomainState>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const generation = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  // ── Initial load: fetch first page (no domain filter), group client-side ──
  useEffect(() => {
    const gen = ++generation.current
    setLoading(true)
    setError(null)

    const params = new URLSearchParams()
    params.set('limit', String(INITIAL_LIMIT))
    params.set('offset', '0')
    if (debouncedSearch) params.set('q', debouncedSearch)
    if (typeFilter !== 'all') params.set('type', typeFilter)

    fetch(`/api/memories?${params}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then((data) => {
        if (gen !== generation.current) return
        const items: Memory[] = Array.isArray(data) ? data : (data.items ?? [])
        items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

        // Group by domain
        const grouped: Record<string, Memory[]> = {}
        for (const m of items) {
          const key = domainKey(m)
          if (!grouped[key]) grouped[key] = []
          grouped[key].push(m)
        }

        // Build domain states — total is unknown until we do a domain-specific count
        // Use items.length as a lower-bound; actual total fetched via loadMore
        const newDomains: Record<string, DomainState> = {}
        for (const [key, mems] of Object.entries(grouped)) {
          newDomains[key] = {
            items: mems,
            total: mems.length, // will be updated on first "load more" if more exist
            loadedOffset: mems.length,
            loadingMore: false,
          }
        }

        // If the initial fetch returned a full page, assume each non-empty domain may have more
        // Trigger a count-only request per active domain to get real totals
        const totalReturned = items.length
        setDomains(newDomains)
        setLoading(false)

        if (totalReturned === INITIAL_LIMIT) {
          // Fetch counts for each active domain so "Load more" can show accurate numbers
          // Skip "other" — can't be reliably queried server-side (no NOT IN filter)
          for (const key of Object.keys(newDomains)) {
            if (key === 'other') continue
            const countParams = new URLSearchParams()
            countParams.set('domain', key)
            countParams.set('limit', '1')
            countParams.set('offset', '0')
            if (debouncedSearch) countParams.set('q', debouncedSearch)
            if (typeFilter !== 'all') countParams.set('type', typeFilter)

            fetch(`/api/memories?${countParams}`)
              .then((r) => r.json())
              .then((d) => {
                if (gen !== generation.current) return
                const serverTotal: number = d.total ?? 0
                setDomains((prev) => {
                  if (!prev[key]) return prev
                  return {
                    ...prev,
                    [key]: { ...prev[key], total: serverTotal },
                  }
                })
              })
              .catch(() => { /* leave total as-is */ })
          }
        }
      })
      .catch((e) => {
        if (gen !== generation.current) return
        setError(e instanceof Error ? e.message : 'Failed to load memories')
        setLoading(false)
      })
  }, [debouncedSearch, typeFilter])

  // ── Load more for a specific domain ──
  const loadMore = useCallback(async (domainKey: string) => {
    const state = domains[domainKey]
    if (!state || state.loadingMore || domainKey === 'other') return
    const gen = generation.current

    setDomains((prev) => ({ ...prev, [domainKey]: { ...prev[domainKey], loadingMore: true } }))

    const params = new URLSearchParams()
    params.set('domain', domainKey)
    params.set('limit', String(PAGE_SIZE))
    params.set('offset', String(state.loadedOffset))
    if (debouncedSearch) params.set('q', debouncedSearch)
    if (typeFilter !== 'all') params.set('type', typeFilter)

    try {
      const res = await fetch(`/api/memories?${params}`)
      if (!res.ok || gen !== generation.current) throw new Error()
      const data = await res.json()
      const newItems: Memory[] = data.items ?? []
      const serverTotal: number = data.total ?? state.total
      setDomains((prev) => ({
        ...prev,
        [domainKey]: {
          items: [...prev[domainKey].items, ...newItems],
          total: serverTotal,
          loadedOffset: prev[domainKey].loadedOffset + newItems.length,
          loadingMore: false,
        },
      }))
    } catch {
      setDomains((prev) => ({ ...prev, [domainKey]: { ...prev[domainKey], loadingMore: false } }))
    }
  }, [domains, debouncedSearch, typeFilter])

  const handleDelete = useCallback((key: string, id: string) => {
    setDomains((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        items: prev[key].items.filter((m) => m.id !== id),
        total: Math.max(0, prev[key].total - 1),
        loadedOffset: Math.max(0, prev[key].loadedOffset - 1),
      },
    }))
  }, [])

  const handleUpdate = useCallback((key: string, updated: Memory) => {
    setDomains((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        items: prev[key].items.map((m) => (m.id === updated.id ? updated : m)),
      },
    }))
  }, [])

  const totalCount = Object.values(domains).reduce((acc, s) => acc + s.total, 0)
  const activeDomains = [...DOMAIN_ORDER, 'other'].filter((d) => domains[d]?.items.length > 0)

  return (
    <div className="flex flex-col h-full">
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-outline-variant/20 px-6 py-4">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-lg font-semibold text-on-surface tracking-headline">Timeline</h1>
            <p className="text-xs text-outline mt-0.5">
              {loading ? 'Loading…' : `${totalCount} memories`}
            </p>
          </div>
          <div className="relative flex-1 max-w-sm">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-outline w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 16 16" strokeWidth="1.5">
              <circle cx="6.5" cy="6.5" r="4" /><line x1="9.5" y1="9.5" x2="13" y2="13" />
            </svg>
            <input
              type="text"
              placeholder="Search memories…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-sm bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/50 focus:bg-surface-container transition-colors"
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setTypeFilter(f.value)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                typeFilter === f.value
                  ? 'bg-primary text-on-primary-container'
                  : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 px-6 py-6">
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-error-container/20 border border-error/20 text-error text-sm">
            <span className="font-medium">Error: </span>{error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => <MemoryCardSkeleton key={i} />)}
          </div>
        ) : activeDomains.length === 0 ? (
          <EmptyState
            icon="◌"
            title="No memories found"
            description={debouncedSearch || typeFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Memories will appear here as they are created by AI sessions.'}
          />
        ) : (
          <div className="space-y-10">
            {activeDomains.map((dk) => {
              const state = domains[dk]
              const hasMore = state.total > state.items.length
              const remaining = state.total - state.items.length
              return (
                <div key={dk} id={`domain-${dk}`}>
                  {/* Section header */}
                  <div className="flex items-center gap-3 mb-4">
                    <h2 className="text-xs font-semibold text-on-surface-variant uppercase tracking-widest">
                      {DOMAIN_LABEL[dk] ?? dk}
                    </h2>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-container-high text-outline font-mono">
                      {state.total}
                    </span>
                    <div className="flex-1 h-px bg-outline-variant/20" />
                  </div>

                  {/* Cards sub-grouped by repo */}
                  {repoGroups(state.items).map(([repo, repoItems]) => (
                    <div key={repo} id={`domain-${dk}-repo-${repo}`} className="mt-2">
                      {/* Repo sub-header */}
                      <div className="flex items-center gap-2 mb-3 pl-8">
                        <span className="text-xs font-mono font-semibold text-on-surface-variant">
                          {repo === 'other' ? 'Other' : repo}
                        </span>
                        <div className="flex-1 h-px bg-outline-variant/10" />
                      </div>

                      <div className="relative">
                        <div
                          className="absolute left-[5px] top-5 bottom-5 w-px"
                          style={{ background: 'repeating-linear-gradient(to bottom, #464554 0, #464554 4px, transparent 4px, transparent 10px)' }}
                        />
                        <div className="space-y-4">
                          {repoItems.map((memory) => (
                            <TimelineCard
                              key={memory.id}
                              memory={memory}
                              onDelete={(id) => handleDelete(dk, id)}
                              onUpdate={(updated) => handleUpdate(dk, updated)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Load more */}
                  {(hasMore || state.loadingMore) && (
                    <div className="mt-4 pl-8">
                      {state.loadingMore ? (
                        <MemoryCardSkeleton />
                      ) : (
                        <button
                          onClick={() => loadMore(dk)}
                          className="px-4 py-2 text-xs rounded-lg bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors border border-outline-variant/20"
                        >
                          Load {Math.min(remaining, PAGE_SIZE)} more · {remaining} remaining
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Timeline Card ─────────────────────────────────────────────────────────────

function TimelineCard({ memory, onDelete, onUpdate }: {
  memory: Memory
  onDelete: (id: string) => void
  onUpdate: (updated: Memory) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editTitle, setEditTitle] = useState(memory.title)
  const [editNarrative, setEditNarrative] = useState(memory.narrative)
  const [editConfidence, setEditConfidence] = useState<1 | 2 | 3>((memory.confidence ?? 2) as 1 | 2 | 3)
  const [editFacts, setEditFacts] = useState<string[]>(memory.facts ?? [])
  const color = typeColor(memory.type)
  const stale = staleness(memory.created_at)

  function startEdit(e: React.MouseEvent) {
    e.stopPropagation()
    setEditTitle(memory.title)
    setEditNarrative(memory.narrative)
    setEditConfidence((memory.confidence ?? 2) as 1 | 2 | 3)
    setEditFacts(memory.facts ?? [])
    setEditing(true)
    setExpanded(true)
  }

  async function handleSave(e: React.MouseEvent) {
    e.stopPropagation()
    setSaving(true)
    try {
      const res = await fetch(`/api/memories/${memory.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: editTitle, narrative: editNarrative, confidence: editConfidence, facts: editFacts }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const updated = await res.json()
      onUpdate(updated)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(e: React.MouseEvent) {
    e.stopPropagation()
    const res = await fetch(`/api/memories/${memory.id}`, { method: 'DELETE' })
    if (res.ok) onDelete(memory.id)
  }

  async function handleConfidenceChange(value: 1 | 2 | 3) {
    const res = await fetch(`/api/memories/${memory.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confidence: value }),
    })
    if (res.ok) {
      const updated = await res.json()
      onUpdate(updated)
    }
  }

  return (
    <div className="relative pl-8">
      <div
        className="absolute left-0 top-[18px] w-3 h-3 rounded-full border-2 z-10"
        style={{ backgroundColor: color, borderColor: '#1b1b1d', boxShadow: `0 0 0 3px ${color}20` }}
      />

      <div
        className={`bg-surface-container rounded-xl border transition-all duration-150 p-4 group ${
          editing ? 'border-primary/40' : 'border-outline-variant/20 hover:border-outline-variant/40 hover:bg-surface-container-high/50 cursor-pointer'
        }`}
        onClick={() => !editing && setExpanded(!expanded)}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <TypeChip type={memory.type} size="sm" />
            {memory.repo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-tertiary-container/40 text-tertiary font-mono truncate max-w-[120px]">
                {memory.repo}
              </span>
            )}
            {stale.level > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                stale.level === 2 ? 'bg-error/15 text-error' : 'bg-warning/15 text-amber-400'
              }`}>
                ~{stale.days}d stale?
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {!editing && (
              <ConfidenceDots
                confidence={memory.confidence ?? 2}
                size="sm"
                onChange={(v) => handleConfidenceChange(v)}
              />
            )}
            {!editing && !deleting && (
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={startEdit}
                  className="p-1 rounded hover:bg-surface-container-high text-outline hover:text-on-surface transition-colors"
                  title="Edit"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M8.5 1.5l2 2-7 7H1.5v-2l7-7z" />
                  </svg>
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); setDeleting(true) }}
                  className="p-1 rounded hover:bg-error/10 text-outline hover:text-error transition-colors"
                  title="Delete"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M1.5 3h9M4 3V2h4v1M5 5v4M7 5v4M2.5 3l.5 7h6l.5-7" />
                  </svg>
                </button>
              </div>
            )}
            {!editing && (
              <svg className={`w-3 h-3 text-outline transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 16 16" strokeWidth="2">
                <path d="M4 6l4 4 4-4" />
              </svg>
            )}
          </div>
        </div>

        {/* Title */}
        {editing ? (
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2 text-sm font-medium text-on-surface focus:outline-none focus:border-primary/50 mb-3"
          />
        ) : (
          <h3 className="text-sm font-semibold text-on-surface leading-snug tracking-tight">{memory.title}</h3>
        )}

        {/* Narrative */}
        {editing ? (
          <textarea
            value={editNarrative}
            onChange={(e) => setEditNarrative(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            rows={4}
            className="w-full bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2 text-xs text-on-surface-variant focus:outline-none focus:border-primary/50 resize-none mb-3"
          />
        ) : (
          <div className={`mt-1.5 text-xs text-on-surface-variant leading-relaxed ${expanded ? '' : 'line-clamp-2'}`}>
            {memory.narrative}
          </div>
        )}

        {/* Edit facts */}
        {editing && (
          <div className="mb-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[10px] text-outline uppercase tracking-widest">Facts</p>
              <button
                onClick={() => setEditFacts((f) => [...f, ''])}
                className="text-[10px] text-primary hover:text-primary/70 transition-colors"
              >
                + add
              </button>
            </div>
            <div className="space-y-1.5">
              {editFacts.map((fact, i) => (
                <div key={i} className="flex gap-1.5 items-start">
                  <span className="text-outline text-xs mt-2 flex-shrink-0">—</span>
                  <input
                    type="text"
                    value={fact}
                    onChange={(e) => setEditFacts((f) => f.map((x, j) => j === i ? e.target.value : x))}
                    className="flex-1 bg-surface-container-low border border-outline-variant/30 rounded px-2 py-1.5 text-xs text-on-surface-variant focus:outline-none focus:border-primary/50"
                  />
                  <button
                    onClick={() => setEditFacts((f) => f.filter((_, j) => j !== i))}
                    className="mt-1.5 text-outline hover:text-error transition-colors flex-shrink-0"
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <line x1="2" y1="2" x2="8" y2="8"/><line x1="8" y1="2" x2="2" y2="8"/>
                    </svg>
                  </button>
                </div>
              ))}
              {editFacts.length === 0 && (
                <p className="text-[10px] text-outline italic">No facts — click + add</p>
              )}
            </div>
          </div>
        )}

        {/* Edit confidence */}
        {editing && (
          <div className="mb-3" onClick={(e) => e.stopPropagation()}>
            <p className="text-[10px] text-outline uppercase tracking-widest mb-1.5">Confidence</p>
            <ConfidenceDots confidence={editConfidence} onChange={setEditConfidence} />
          </div>
        )}

        {/* Edit actions */}
        {editing && (
          <div className="flex gap-2 mb-2" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-3 py-1.5 text-xs rounded-lg bg-primary/20 text-primary hover:bg-primary/30 transition-colors disabled:opacity-40"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setEditing(false) }}
              className="px-3 py-1.5 text-xs rounded-lg bg-surface-container-high text-on-surface-variant hover:bg-surface-container transition-colors"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Delete confirmation */}
        {deleting && (
          <div className="flex items-center gap-2 mt-2 py-2 border-t border-error/20" onClick={(e) => e.stopPropagation()}>
            <span className="text-xs text-error flex-1">Delete this memory?</span>
            <button onClick={handleDelete} className="px-3 py-1 text-xs rounded-lg bg-error/15 text-error hover:bg-error/25 transition-colors">Delete</button>
            <button onClick={(e) => { e.stopPropagation(); setDeleting(false) }} className="px-3 py-1 text-xs rounded-lg bg-surface-container text-on-surface-variant hover:bg-surface-container-high transition-colors">Cancel</button>
          </div>
        )}

        {/* Expanded details */}
        {expanded && !editing && (
          <div className="mt-3 pt-3 border-t border-outline-variant/20 space-y-3">
            {memory.facts && memory.facts.length > 0 && (
              <div>
                <p className="text-[10px] text-outline uppercase tracking-widest mb-1.5">Facts</p>
                <ul className="space-y-1">
                  {memory.facts.map((f, i) => (
                    <li key={i} className="flex gap-2 text-xs text-on-surface-variant">
                      <span className="text-outline flex-shrink-0">—</span>
                      <span className="leading-relaxed">{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div>
                <span className="text-outline">ID</span>
                <p className="font-mono text-on-surface-variant truncate">{memory.id}</p>
              </div>
              {memory.files && memory.files.length > 0 && (
                <div className="col-span-2">
                  <span className="text-outline">Files</span>
                  <div className="mt-0.5 space-y-0.5">
                    {memory.files.slice(0, 5).map((f) => (
                      <p key={f} className="font-mono text-tertiary truncate">{f}</p>
                    ))}
                    {memory.files.length > 5 && (
                      <p className="text-outline">+{memory.files.length - 5} more</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        {!editing && (
          <div className="flex items-center justify-between gap-2 mt-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {memory.tags?.slice(0, 4).map((tag) => (
                <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-mono">
                  #{tag}
                </span>
              ))}
              {memory.tags && memory.tags.length > 4 && (
                <span className="text-[10px] text-outline">+{memory.tags.length - 4}</span>
              )}
            </div>
            <span className="text-[10px] text-outline flex-shrink-0 font-mono" suppressHydrationWarning>
              {formatRelativeTime(memory.created_at)}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
