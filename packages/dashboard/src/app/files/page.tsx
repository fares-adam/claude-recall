'use client'

import { useState, useEffect, useCallback } from 'react'
import type { Memory } from '@/lib/types'
import TypeChip from '@/components/TypeChip'
import ConfidenceDots from '@/components/ConfidenceDots'
import EmptyState from '@/components/EmptyState'
import { Skeleton } from '@/components/Skeleton'
import { formatRelativeTime } from '@/lib/utils'

interface RawFile {
  filePath: string
  repo: string | null
  count: number
}

interface FileNode {
  path: string
  basename: string
  count: number
}

interface DirNode {
  name: string
  fullPath: string
  files: FileNode[]
  children: DirNode[]
  totalCount: number
}

interface Selection {
  path: string
  type: 'file' | 'folder'
  repo: string | null
}

function buildTree(files: RawFile[]): DirNode {
  const root: DirNode = { name: '', fullPath: '', files: [], children: [], totalCount: 0 }

  for (const { filePath, count } of files) {
    const parts = filePath.split('/').filter(Boolean)
    let node = root

    for (let i = 0; i < parts.length - 1; i++) {
      const dirPath = parts.slice(0, i + 1).join('/')
      let child = node.children.find((c) => c.fullPath === dirPath)
      if (!child) {
        child = { name: parts[i], fullPath: dirPath, files: [], children: [], totalCount: 0 }
        node.children.push(child)
      }
      node = child
    }

    node.files.push({ path: filePath, basename: parts[parts.length - 1], count })
  }

  function calcTotal(n: DirNode): number {
    const fileTotal = n.files.reduce((s, f) => s + f.count, 0)
    const childTotal = n.children.reduce((s, c) => s + calcTotal(c), 0)
    n.totalCount = fileTotal + childTotal
    return n.totalCount
  }
  calcTotal(root)

  return root
}

function FileIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M2 1h6l2 2v8H2V1z" />
      <path d="M8 1v2h2" />
    </svg>
  )
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
      {open ? (
        <path d="M1 3h4l1 1.5h5v6H1V3z" />
      ) : (
        <path d="M1 2.5h3.5l1 1.5H11V9H1V2.5z" />
      )}
    </svg>
  )
}

interface DirNodeViewProps {
  node: DirNode
  depth: number
  repo: string | null
  selected: Selection | null
  onSelect: (sel: Selection) => void
}

function DirNodeView({ node, depth, repo, selected, onSelect }: DirNodeViewProps) {
  const [open, setOpen] = useState(depth < 2)
  const hasChildren = node.children.length > 0 || node.files.length > 0
  if (!hasChildren) return null

  const isSelected = selected?.path === node.fullPath && selected?.type === 'folder'

  return (
    <div>
      {node.name && (
        <div
          className={`flex items-center group transition-colors ${
            isSelected ? 'bg-surface-container-high' : 'hover:bg-surface-container'
          }`}
          style={{ paddingLeft: `${12 + depth * 12}px`, paddingRight: '12px' }}
        >
          {/* Chevron — expand/collapse only */}
          <button
            onClick={() => setOpen(!open)}
            className="flex-shrink-0 w-5 h-6 flex items-center justify-center text-outline hover:text-on-surface transition-colors"
          >
            <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor" style={{ transform: open ? 'rotate(90deg)' : undefined }}>
              <path d="M2 1l4 3-4 3V1z" />
            </svg>
          </button>

          {/* Folder label — selects to show memories */}
          <button
            onClick={() => onSelect({ path: node.fullPath, type: 'folder', repo })}
            className={`flex items-center gap-1.5 flex-1 min-w-0 py-1.5 text-xs transition-colors ${
              isSelected ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className={isSelected ? 'text-primary/70' : 'text-tertiary/70'}>
              <FolderIcon open={open} />
            </span>
            <span className="flex-1 text-left truncate font-mono text-[11px]">{node.name}</span>
            {node.totalCount > 0 && (
              <span className={`text-[9px] px-1 rounded font-mono ${
                isSelected ? 'bg-primary/20 text-primary' : 'bg-surface-container text-outline'
              }`}>
                {node.totalCount}
              </span>
            )}
          </button>
        </div>
      )}

      {open && (
        <>
          {node.children.map((child) => (
            <DirNodeView
              key={child.fullPath}
              node={child}
              depth={depth + 1}
              repo={repo}
              selected={selected}
              onSelect={onSelect}
            />
          ))}
          {node.files.map((file) => {
            const fileSel = selected?.path === file.path && selected?.type === 'file'
            return (
              <button
                key={file.path}
                onClick={() => onSelect({ path: file.path, type: 'file', repo })}
                className={`w-full flex items-center gap-1.5 py-1.5 text-xs transition-colors ${
                  fileSel
                    ? 'bg-surface-container-high text-primary'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
                style={{ paddingLeft: `${32 + depth * 12}px`, paddingRight: '12px' }}
              >
                <span className="text-outline flex-shrink-0">
                  <FileIcon />
                </span>
                <span className="flex-1 text-left truncate font-mono text-[11px]">{file.basename}</span>
                {file.count > 0 && (
                  <span className={`text-[9px] px-1 rounded font-mono flex-shrink-0 ${
                    fileSel ? 'bg-primary/20 text-primary' : 'bg-surface-container text-outline'
                  }`}>
                    {file.count}
                  </span>
                )}
              </button>
            )
          })}
        </>
      )}
    </div>
  )
}

export default function FilesPage() {
  const [rawFiles, setRawFiles] = useState<RawFile[]>([])
  const [selected, setSelected] = useState<Selection | null>(null)
  const [memories, setMemories] = useState<Memory[]>([])
  const [loadingFiles, setLoadingFiles] = useState(true)
  const [loadingMemories, setLoadingMemories] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    setLoadingFiles(true)
    fetch('/api/files')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((data) => setRawFiles(data as RawFile[]))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingFiles(false))
  }, [])

  const loadMemories = useCallback((sel: Selection) => {
    setSelected(sel)
    setLoadingMemories(true)
    setMemories([])

    const repoParam = sel.repo ? `&repo=${encodeURIComponent(sel.repo)}` : ''
    const url = sel.type === 'folder'
      ? `/api/memories/by-folder?path=${encodeURIComponent(sel.path)}${repoParam}`
      : `/api/memories/by-file?path=${encodeURIComponent(sel.path)}${repoParam}`

    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((data) => setMemories(Array.isArray(data) ? data : []))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingMemories(false))
  }, [])

  // Group by repo
  const byRepo = rawFiles.reduce<Record<string, RawFile[]>>((acc, f) => {
    const key = f.repo ?? '(no repo)'
    ;(acc[key] ??= []).push(f)
    return acc
  }, {})

  const filteredByRepo: Record<string, RawFile[]> = search
    ? Object.fromEntries(
        Object.entries(byRepo).map(([repo, files]) => [
          repo,
          files.filter((f: RawFile) => f.filePath.toLowerCase().includes(search.toLowerCase())),
        ]).filter(([, files]) => (files as RawFile[]).length > 0)
      )
    : byRepo

  const totalFiles = rawFiles.length

  return (
    <div className="flex h-full">
      {/* Left panel */}
      <div className="w-80 flex-shrink-0 flex flex-col bg-surface-container-low border-r border-outline-variant/15 h-full overflow-hidden">
        <div className="px-4 py-4 border-b border-outline-variant/15">
          <h2 className="text-sm font-semibold text-on-surface mb-3 tracking-headline">File Explorer</h2>
          <div className="relative">
            <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-outline w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 16 16" strokeWidth="1.5">
              <circle cx="6.5" cy="6.5" r="4" />
              <line x1="9.5" y1="9.5" x2="13" y2="13" />
            </svg>
            <input
              type="text"
              placeholder="Filter files…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-7 pr-3 py-1.5 text-xs bg-surface-container border border-outline-variant/30 rounded-lg text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/50 transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {loadingFiles ? (
            <div className="px-4 space-y-2 py-2">
              {[...Array(8)].map((_, i) => (
                <Skeleton key={i} className={`h-5 ${i % 3 === 0 ? 'w-3/4' : 'w-full'}`} />
              ))}
            </div>
          ) : error ? (
            <div className="px-4 py-3 text-xs text-error">{error}</div>
          ) : rawFiles.length === 0 ? (
            <div className="px-4 py-6 text-xs text-outline text-center">No files found</div>
          ) : (
            Object.entries(filteredByRepo).map(([repo, files]) => {
              const repoNull = repo === '(no repo)' ? null : repo
              const tree = buildTree(files)
              const repoSelected = selected?.path === repo && selected?.type === 'folder'
              return (
                <div key={repo} className="mb-1">
                  {/* Repo header */}
                  <button
                    onClick={() => loadMemories({ path: repo, type: 'folder', repo: repoNull })}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold transition-colors ${
                      repoSelected
                        ? 'bg-surface-container-high text-primary'
                        : 'text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" className="flex-shrink-0">
                      <rect x="1" y="2" width="10" height="8" rx="1.5" />
                      <path d="M1 5h10" />
                      <circle cx="3.5" cy="3.5" r="0.5" fill="currentColor" stroke="none" />
                    </svg>
                    <span className="flex-1 text-left truncate font-mono">{repo}</span>
                    <span className="text-[9px] px-1 rounded bg-surface-container text-outline font-mono flex-shrink-0">
                      {files.length}
                    </span>
                  </button>

                  <DirNodeView
                    node={tree}
                    depth={0}
                    repo={repoNull}
                    selected={selected}
                    onSelect={loadMemories}
                  />
                </div>
              )
            })
          )}
        </div>

        <div className="px-4 py-3 border-t border-outline-variant/15">
          <p className="text-[10px] text-outline font-mono">{totalFiles} files · {Object.keys(byRepo).length} repos</p>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selected ? (
          <>
            <div className="px-6 py-4 border-b border-outline-variant/15 bg-surface-container-low/50">
              <div className="flex items-center gap-2">
                {selected.type === 'folder' ? (
                  <svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" className="text-tertiary flex-shrink-0">
                    <path d="M1 3h4l1 1.5h5v6H1V3z" />
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" className="text-tertiary flex-shrink-0">
                    <path d="M2.5 1.5h6.5l2.5 2.5V12.5H2.5V1.5z" />
                    <path d="M9 1.5V4H11.5" />
                  </svg>
                )}
                <p className="font-mono text-xs text-tertiary truncate">{selected.path}</p>
                {selected.repo && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-tertiary-container/40 text-tertiary font-mono flex-shrink-0">
                    {selected.repo}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-outline mt-1 ml-5">
                {loadingMemories ? 'Loading…' : `${memories.length} ${selected.type === 'folder' ? 'memories in subtree' : 'memories'}`}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {loadingMemories ? (
                <div className="space-y-3">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="bg-surface-container rounded-xl p-4 border border-outline-variant/20 animate-pulse">
                      <div className="flex gap-2 mb-2">
                        <Skeleton className="w-16 h-4 rounded-full" />
                        <Skeleton className="w-12 h-4 rounded-full" />
                      </div>
                      <Skeleton className="h-4 w-2/3 mb-2" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  ))}
                </div>
              ) : memories.length === 0 ? (
                <EmptyState
                  icon="◎"
                  title={`No memories for this ${selected.type}`}
                  description={`This ${selected.type} hasn't been referenced in any memories yet.`}
                />
              ) : (
                <div className="space-y-3">
                  {memories.map((memory) => (
                    <FileMemoryCard key={memory.id} memory={memory} selectedPath={selected.path} />
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              icon="⌗"
              title="Select a file or folder"
              description="Browse the file tree on the left. Click a folder to see all memories in its subtree, or a file for file-specific memories."
            />
          </div>
        )}
      </div>
    </div>
  )
}

function FileMemoryCard({ memory, selectedPath }: { memory: Memory; selectedPath: string }) {
  const [expanded, setExpanded] = useState(false)

  // Highlight files that are directly under the selected path
  const relevantFiles = memory.files?.filter((f) =>
    f === selectedPath || f.startsWith(selectedPath.endsWith('/') ? selectedPath : selectedPath + '/')
  ) ?? []

  return (
    <button className="w-full text-left" onClick={() => setExpanded(!expanded)}>
      <div className="bg-surface-container rounded-xl border border-outline-variant/20 hover:border-outline-variant/40 transition-all p-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <TypeChip type={memory.type} size="sm" />
              {memory.domain && memory.domain.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary-container/60 text-secondary font-medium uppercase tracking-wide">
                  {memory.domain[0]}
                </span>
              )}
            </div>
            <h3 className="text-sm font-medium text-on-surface truncate">{memory.title}</h3>
            {expanded && (
              <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">{memory.narrative}</p>
            )}
            {expanded && relevantFiles.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {relevantFiles.map((f) => (
                  <span key={f} className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono">
                    {f}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col items-end gap-2 flex-shrink-0">
            <ConfidenceDots confidence={memory.confidence} size="sm" />
            <span className="text-[10px] text-outline font-mono" suppressHydrationWarning>
              {formatRelativeTime(memory.created_at)}
            </span>
          </div>
        </div>

        {memory.tags && memory.tags.length > 0 && (
          <div className="flex gap-1.5 mt-2.5 flex-wrap">
            {memory.tags.slice(0, 5).map((tag) => (
              <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-mono">
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </button>
  )
}
