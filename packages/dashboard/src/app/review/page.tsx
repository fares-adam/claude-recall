'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import type { PendingReview } from '@/lib/types'
import TypeChip from '@/components/TypeChip'
import ConfidenceDots from '@/components/ConfidenceDots'
import EmptyState from '@/components/EmptyState'
import { Skeleton } from '@/components/Skeleton'
import { formatRelativeTime, formatDateTime } from '@/lib/utils'

export default function ReviewPage() {
  const [items, setItems] = useState<PendingReview[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [reviewed, setReviewed] = useState<Set<string>>(new Set())
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')
  const [editConfidence, setEditConfidence] = useState<1 | 2 | 3>(2)
  const [utcTime, setUtcTime] = useState('')
  const [notification, setNotification] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // Update UTC clock
  useEffect(() => {
    function tick() {
      setUtcTime(new Date().toUTCString().slice(17, 25) + ' UTC')
    }
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [])

  const loadItems = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/review/pending?limit=50')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const list: PendingReview[] = Array.isArray(data) ? data : (data.items ?? data.data ?? [])
      // Show pending first
      list.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1
        if (a.status !== 'pending' && b.status === 'pending') return 1
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      })
      setItems(list)
      setSelectedIndex(0)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadItems()
  }, [loadItems])

  // Sync edit fields with selected item
  const selectedItem = items[selectedIndex]
  useEffect(() => {
    if (selectedItem) {
      setEditTitle(selectedItem.title)
      setEditBody(selectedItem.narrative)
      setEditConfidence(2)
      setActionError(null)
    }
  }, [selectedIndex, selectedItem])

  // Keyboard navigation
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if (e.key === 'j' || e.key === 'J') {
        e.preventDefault()
        setSelectedIndex((i) => Math.min(i + 1, items.length - 1))
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault()
        setSelectedIndex((i) => Math.max(i - 1, 0))
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault()
        if (selectedItem?.status === 'pending') handleApprove()
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault()
        if (selectedItem?.status === 'pending') handleDecline()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, selectedIndex, selectedItem, editTitle, editBody])

  // Scroll selected item into view
  useEffect(() => {
    const el = listRef.current?.children[selectedIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedIndex])

  function showNotification(msg: string, type: 'success' | 'error') {
    setNotification({ msg, type })
    setTimeout(() => setNotification(null), 3000)
  }

  async function handleApprove(useEdits = false) {
    if (!selectedItem || actionLoading) return
    setActionLoading(true)
    setActionError(null)
    try {
      const edits: Record<string, unknown> = { confidence: editConfidence }
      if (useEdits) {
        if (editTitle !== selectedItem.title) edits.title = editTitle
        if (editBody !== selectedItem.narrative) edits.narrative = editBody
      }
      const body: Record<string, unknown> = { status: 'approved', edits }
      const res = await fetch(`/api/review/${selectedItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setReviewed((prev) => new Set([...prev, selectedItem.id]))
      setItems((prev) =>
        prev.map((item) =>
          item.id === selectedItem.id ? { ...item, status: 'approved' } : item,
        ),
      )
      showNotification('Approved ✓', 'success')
      // Auto-advance to next pending
      const nextIndex = items.findIndex((item, i) => i > selectedIndex && item.status === 'pending')
      if (nextIndex !== -1) setSelectedIndex(nextIndex)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed'
      setActionError(msg)
      showNotification(msg, 'error')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleDecline() {
    if (!selectedItem || actionLoading) return
    setActionLoading(true)
    setActionError(null)
    try {
      const res = await fetch(`/api/review/${selectedItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'declined' }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setReviewed((prev) => new Set([...prev, selectedItem.id]))
      setItems((prev) =>
        prev.map((item) =>
          item.id === selectedItem.id ? { ...item, status: 'declined' } : item,
        ),
      )
      showNotification('Declined', 'success')
      const nextIndex = items.findIndex((item, i) => i > selectedIndex && item.status === 'pending')
      if (nextIndex !== -1) setSelectedIndex(nextIndex)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed'
      setActionError(msg)
      showNotification(msg, 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const pendingItems = items.filter((i) => i.status === 'pending')
  const reviewedCount = items.filter((i) => i.status !== 'pending' || reviewed.has(i.id)).length

  return (
    <div className="flex flex-col h-full relative">
      {/* Notification toast */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-lg text-sm font-medium shadow-xl transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-400/20 text-emerald-400 border border-emerald-400/30'
              : 'bg-error/20 text-error border border-error/30'
          }`}
        >
          {notification.msg}
        </div>
      )}

      {/* Header */}
      <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-on-surface tracking-headline">Review Queue</h1>
          <p className="text-xs text-outline mt-0.5">
            {pendingItems.length} pending · {items.length} total
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-outline font-mono">
          <span>J/K navigate</span>
          <span className="w-px h-3 bg-outline-variant" />
          <span>A approve</span>
          <span className="w-px h-3 bg-outline-variant" />
          <span>D decline</span>
        </div>
      </div>

      {/* Main body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left panel — review list */}
        <div className="w-80 flex-shrink-0 flex flex-col border-r border-outline-variant/15 overflow-hidden">
          <div className="flex-1 overflow-y-auto py-2" ref={listRef}>
            {loading ? (
              <div className="px-3 space-y-2 py-2">
                {[...Array(6)].map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-xl" />
                ))}
              </div>
            ) : error ? (
              <div className="px-4 py-3 text-xs text-error">{error}</div>
            ) : items.length === 0 ? (
              <EmptyState icon="✓" title="Queue is empty" description="All memories have been reviewed." />
            ) : (
              items.map((item, i) => (
                <ReviewListItem
                  key={item.id}
                  item={item}
                  isSelected={i === selectedIndex}
                  onClick={() => setSelectedIndex(i)}
                />
              ))
            )}
          </div>
        </div>

        {/* Right panel — detail */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!selectedItem ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState icon="◎" title="Select an item to review" />
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto px-6 py-5">
                {/* Meta row */}
                <div className="flex items-center gap-2 flex-wrap mb-4">
                  <TypeChip type={selectedItem.type} />
                  {selectedItem.domain && selectedItem.domain.length > 0 && (
                    <span className="text-[10px] px-2 py-1 rounded bg-secondary-container/60 text-secondary font-medium uppercase tracking-wide">
                      {selectedItem.domain[0]}
                    </span>
                  )}
                  {selectedItem.repo && (
                    <span className="text-[10px] px-2 py-1 rounded bg-tertiary-container/40 text-tertiary font-mono">
                      {selectedItem.repo}
                    </span>
                  )}
                  {selectedItem.git_branch && (
                    <span className="text-[10px] px-2 py-1 rounded bg-outline-variant/30 text-on-surface-variant font-mono">
                      ⎇ {selectedItem.git_branch}
                    </span>
                  )}
                  <ConfidenceDots confidence={selectedItem.confidence ?? 2} />
                  {selectedItem.status !== 'pending' && (
                    <span
                      className={`text-[10px] px-2 py-1 rounded-full font-medium ${
                        selectedItem.status === 'approved'
                          ? 'bg-emerald-400/15 text-emerald-400'
                          : 'bg-error/15 text-error'
                      }`}
                    >
                      {selectedItem.status}
                    </span>
                  )}
                </div>

                {/* Title */}
                <div className="mb-4">
                  <label className="text-[10px] text-outline uppercase tracking-widest block mb-1.5">
                    Title
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    disabled={selectedItem.status !== 'pending'}
                    className="w-full bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2.5 text-sm font-medium text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>

                {/* Body */}
                <div className="mb-4">
                  <label className="text-[10px] text-outline uppercase tracking-widest block mb-1.5">
                    Body
                  </label>
                  <textarea
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    disabled={selectedItem.status !== 'pending'}
                    rows={6}
                    className="w-full bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2.5 text-sm text-on-surface-variant leading-relaxed placeholder:text-outline focus:outline-none focus:border-primary/50 transition-colors resize-none disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>

                {/* Confidence */}
                <div className="mb-4">
                  <label className="text-[10px] text-outline uppercase tracking-widest block mb-1.5">
                    Confidence (on approval)
                  </label>
                  <ConfidenceDots confidence={editConfidence} onChange={setEditConfidence} />
                </div>

                {/* Facts */}
                {selectedItem.facts && selectedItem.facts.length > 0 && (
                  <div className="mb-4">
                    <label className="text-[10px] text-outline uppercase tracking-widest block mb-1.5">
                      Facts
                    </label>
                    <ul className="space-y-1">
                      {selectedItem.facts.map((fact, i) => (
                        <li key={i} className="flex gap-2 text-xs text-on-surface-variant">
                          <span className="text-outline flex-shrink-0 mt-0.5">—</span>
                          <span className="leading-relaxed">{fact}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Tags */}
                {selectedItem.tags && selectedItem.tags.length > 0 && (
                  <div className="mb-4">
                    <label className="text-[10px] text-outline uppercase tracking-widest block mb-1.5">
                      Tags
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedItem.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-xs px-2 py-1 rounded-full bg-surface-container text-on-surface-variant font-mono"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Files */}
                {selectedItem.files && selectedItem.files.length > 0 && (
                  <div className="mb-4">
                    <label className="text-[10px] text-outline uppercase tracking-widest block mb-1.5">
                      Files
                    </label>
                    <div className="space-y-1">
                      {selectedItem.files.map((f) => (
                        <p key={f} className="text-xs font-mono text-tertiary">{f}</p>
                      ))}
                    </div>
                  </div>
                )}

                {/* Metadata */}
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-outline-variant/15">
                  <div>
                    <p className="text-[10px] text-outline uppercase tracking-widest mb-1">ID</p>
                    <p className="text-[10px] font-mono text-on-surface-variant break-all">{selectedItem.id}</p>
                  </div>
                  {selectedItem.session_id && (
                    <div>
                      <p className="text-[10px] text-outline uppercase tracking-widest mb-1">Session</p>
                      <p className="text-[10px] font-mono text-on-surface-variant break-all">{selectedItem.session_id}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-[10px] text-outline uppercase tracking-widest mb-1">Created</p>
                    <p className="text-[10px] text-on-surface-variant" suppressHydrationWarning>{formatDateTime(selectedItem.created_at)}</p>
                  </div>
                </div>

                {actionError && (
                  <div className="mt-4 p-3 rounded-lg bg-error-container/20 border border-error/20 text-error text-xs">
                    {actionError}
                  </div>
                )}
              </div>

              {/* Action bar */}
              {selectedItem.status === 'pending' && (
                <div className="px-6 py-4 border-t border-outline-variant/20 bg-surface-container-low/50">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleDecline}
                      disabled={actionLoading}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-error-container/20 text-error border border-error/20 hover:bg-error-container/30 transition-colors text-sm font-medium disabled:opacity-40"
                    >
                      <span className="font-mono text-[10px] bg-error/20 px-1 rounded">D</span>
                      Decline
                    </button>

                    <button
                      onClick={() => handleApprove(true)}
                      disabled={actionLoading}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-secondary-container/40 text-secondary border border-secondary/20 hover:bg-secondary-container/60 transition-colors text-sm font-medium disabled:opacity-40"
                    >
                      Edit & Approve
                    </button>

                    <button
                      onClick={() => handleApprove(false)}
                      disabled={actionLoading}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-400/15 text-emerald-400 border border-emerald-400/20 hover:bg-emerald-400/25 transition-colors text-sm font-semibold ml-auto disabled:opacity-40"
                    >
                      <span className="font-mono text-[10px] bg-emerald-400/20 px-1 rounded">A</span>
                      Approve
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Status bar */}
      <div className="px-6 py-2.5 border-t border-outline-variant/20 bg-surface-container-lowest flex items-center justify-between text-[10px] text-outline font-mono">
        <div className="flex items-center gap-4">
          <span>
            {reviewedCount} / {items.length} reviewed
          </span>
          {items.length > 0 && (
            <div className="w-32 h-1 bg-surface-container rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${(reviewedCount / items.length) * 100}%` }}
              />
            </div>
          )}
          <span>{pendingItems.length} pending</span>
        </div>
        <span>{utcTime}</span>
      </div>
    </div>
  )
}

function ReviewListItem({
  item,
  isSelected,
  onClick,
}: {
  item: PendingReview
  isSelected: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-3 py-2.5 mx-1 rounded-xl transition-all mb-1 ${
        isSelected
          ? 'bg-surface-container-high'
          : 'hover:bg-surface-container'
      } ${item.status !== 'pending' ? 'opacity-50' : ''}`}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            <TypeChip type={item.type} size="sm" />
            {item.status !== 'pending' && (
              <span
                className={`text-[9px] px-1.5 rounded-full font-medium ${
                  item.status === 'approved'
                    ? 'bg-emerald-400/15 text-emerald-400'
                    : 'bg-error/15 text-error'
                }`}
              >
                {item.status}
              </span>
            )}
          </div>
          <p className={`text-xs font-medium leading-snug truncate ${isSelected ? 'text-on-surface' : 'text-on-surface-variant'}`}>
            {item.title}
          </p>
          <p className="text-[10px] text-outline mt-0.5 line-clamp-2 leading-relaxed">
            {item.narrative}
          </p>
        </div>
        <div className="flex-shrink-0 text-right">
          <ConfidenceDots confidence={item.confidence ?? 2} size="sm" />
          <p className="text-[9px] text-outline mt-1 font-mono" suppressHydrationWarning>
            {formatRelativeTime(item.created_at)}
          </p>
        </div>
      </div>
    </button>
  )
}
