'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { DOMAIN_ORDER, DOMAIN_LABEL, isDomain } from '@/lib/domains'

interface DomainRepoCount {
  domain: string
  repo: string
  count: number
}

function TimelineIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="3" cy="4" r="1.5" />
      <circle cx="3" cy="8" r="1.5" />
      <circle cx="3" cy="12" r="1.5" />
      <line x1="5" y1="4" x2="14" y2="4" />
      <line x1="5" y1="8" x2="12" y2="8" />
      <line x1="5" y1="12" x2="13" y2="12" />
    </svg>
  )
}

function FolderIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M1.5 3.5h4l1.5 2H14.5v8H1.5V3.5z" />
    </svg>
  )
}

function ReviewIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M2 2.5h12M2 6h8M2 9.5h9" />
      <circle cx="12" cy="11" r="3" />
      <path d="M10.8 11l.8.8 1.8-1.6" />
    </svg>
  )
}

// domain → sorted repo list (known repos first, 'other' last)
function buildTree(rows: DomainRepoCount[]): Record<string, string[]> {
  const tree: Record<string, Set<string>> = {}
  for (const { domain, repo } of rows) {
    const dk = isDomain(domain) ? domain : 'other'
    if (!tree[dk]) tree[dk] = new Set()
    tree[dk].add(repo ?? 'other')
  }
  const result: Record<string, string[]> = {}
  for (const [dk, repos] of Object.entries(tree)) {
    const sorted = [...repos].filter((r) => r !== 'other').sort()
    if (repos.has('other')) sorted.push('other')
    result[dk] = sorted
  }
  return result
}

export default function Sidebar() {
  const pathname = usePathname()
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [tree, setTree] = useState<Record<string, string[]>>({})
  const [activeAnchor, setActiveAnchor] = useState('')
  const isTimeline = pathname === '/'

  useEffect(() => {
    fetch('/api/review/pending')
      .then((r) => r.json())
      .then((data) => { setPendingCount(Array.isArray(data) ? data.length : 0) })
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetch('/api/memories/summary')
      .then((r) => r.json())
      .then((rows: DomainRepoCount[]) => setTree(buildTree(rows)))
      .catch(() => {})
  }, [])

  // Highlight active domain+repo via IntersectionObserver
  useEffect(() => {
    if (!isTimeline) return
    const observers: IntersectionObserver[] = []

    const observe = (id: string) => {
      const el = document.getElementById(id)
      if (!el) return
      const obs = new IntersectionObserver(
        ([entry]) => { if (entry.isIntersecting) setActiveAnchor(id) },
        { rootMargin: '-15% 0px -75% 0px', threshold: 0 },
      )
      obs.observe(el)
      observers.push(obs)
    }

    for (const [dk, repos] of Object.entries(tree)) {
      observe(`domain-${dk}`)
      for (const repo of repos) {
        observe(`domain-${dk}-repo-${repo}`)
      }
    }

    return () => observers.forEach((o) => o.disconnect())
  }, [isTimeline, tree])

  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const activeDomains: string[] = DOMAIN_ORDER.filter((dk) => tree[dk])
  if (tree['other']) activeDomains.push('other')

  return (
    <aside className="w-60 flex-shrink-0 h-screen flex flex-col bg-surface-container-low sticky top-0">
      {/* Logo */}
      <div className="px-5 pt-6 pb-5 border-b border-outline-variant/20">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-primary/20 flex items-center justify-center">
            <span className="text-primary text-xs font-mono font-bold">R</span>
          </div>
          <div>
            <h1 className="font-mono font-bold text-primary tracking-widest text-sm leading-tight">RECALL</h1>
            <p className="text-[10px] text-outline leading-tight mt-0.5">Cognitive Archive</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto">
        <div className="space-y-0.5">

          {/* Timeline + domain tree */}
          <div>
            <Link
              href="/"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 ${
                isTimeline
                  ? 'text-primary bg-surface-container-high font-medium'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
              }`}
            >
              <span className="flex-shrink-0"><TimelineIcon /></span>
              <span className="flex-1">Timeline</span>
            </Link>

            {isTimeline && activeDomains.length > 0 && (
              <div className="mt-1 ml-3 pl-3 border-l border-outline-variant/20 space-y-0.5">
                {activeDomains.map((dk) => {
                  const repos = tree[dk] ?? []
                  const domainId = `domain-${dk}`
                  const domainActive = activeAnchor === domainId || repos.some((r) => activeAnchor === `domain-${dk}-repo-${r}`)
                  return (
                    <div key={dk}>
                      {/* Domain row */}
                      <button
                        onClick={() => scrollTo(domainId)}
                        className={`w-full text-left px-2 py-1.5 rounded text-[11px] font-medium transition-colors ${
                          domainActive
                            ? 'text-on-surface'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {DOMAIN_LABEL[dk as keyof typeof DOMAIN_LABEL] ?? dk}
                      </button>

                      {/* Repo sub-rows */}
                      {repos.length > 0 && (
                        <div className="ml-2 pl-2 border-l border-outline-variant/10 space-y-0.5">
                          {repos.map((repo) => {
                            const repoId = `domain-${dk}-repo-${repo}`
                            const repoActive = activeAnchor === repoId
                            return (
                              <button
                                key={repo}
                                onClick={() => scrollTo(repoId)}
                                className={`w-full text-left px-2 py-1.5 rounded text-sm font-mono font-medium transition-colors truncate ${
                                  repoActive
                                    ? 'text-primary bg-surface-container'
                                    : 'text-on-surface hover:text-white hover:bg-surface-container'
                                }`}
                              >
                                {repo === 'other' ? 'Other' : repo}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* File Explorer */}
          <Link
            href="/files"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 ${
              pathname.startsWith('/files')
                ? 'text-primary bg-surface-container-high font-medium'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            <span className="flex-shrink-0"><FolderIcon /></span>
            <span className="flex-1">File Explorer</span>
          </Link>

          {/* Review Queue */}
          <Link
            href="/review"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 ${
              pathname.startsWith('/review')
                ? 'text-primary bg-surface-container-high font-medium'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            <span className="flex-shrink-0"><ReviewIcon /></span>
            <span className="flex-1">Review Queue</span>
            {pendingCount > 0 && (
              <span className="flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-on-primary-container text-[10px] font-bold flex items-center justify-center font-mono">
                {pendingCount > 99 ? '99+' : pendingCount}
              </span>
            )}
          </Link>

        </div>
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-outline-variant/20">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[10px] text-outline font-mono">Worker :37800</span>
        </div>
      </div>
    </aside>
  )
}
