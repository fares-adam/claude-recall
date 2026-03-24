import type { Memory, PendingReview, Stats } from './types'

const BASE = process.env.NEXT_PUBLIC_WORKER_URL || 'http://localhost:37800'

function buildUrl(path: string, params?: Record<string, string>): string {
  const url = new URL(`${BASE}${path}`)
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
    })
  }
  return url.toString()
}

export async function fetchMemories(params?: Record<string, string>): Promise<Memory[]> {
  const res = await fetch(buildUrl('/api/memories', params), { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to fetch memories: ${res.status}`)
  const data = await res.json()
  // Worker may return { memories: [...] } or plain array
  return Array.isArray(data) ? data : (data.memories ?? data.data ?? [])
}

export async function fetchMemoryById(id: string): Promise<Memory> {
  const res = await fetch(buildUrl(`/api/memories/${id}`), { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to fetch memory: ${res.status}`)
  return res.json()
}

export async function fetchLinkedMemories(id: string): Promise<Memory[]> {
  const res = await fetch(buildUrl(`/api/memories/${id}/linked`), { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to fetch linked memories: ${res.status}`)
  const data = await res.json()
  return Array.isArray(data) ? data : (data.memories ?? [])
}

export async function deleteMemory(id: string): Promise<void> {
  const res = await fetch(buildUrl(`/api/memories/${id}`), { method: 'DELETE' })
  if (!res.ok) throw new Error(`Failed to delete memory: ${res.status}`)
}


export async function fetchPending(params?: Record<string, string>): Promise<PendingReview[]> {
  const res = await fetch(buildUrl('/api/review', params), { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to fetch pending: ${res.status}`)
  const data = await res.json()
  return Array.isArray(data) ? data : (data.items ?? data.data ?? [])
}

export async function fetchStats(): Promise<Stats> {
  const res = await fetch(buildUrl('/api/meta/stats'), { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to fetch stats: ${res.status}`)
  return res.json()
}

export async function fetchFiles(): Promise<string[]> {
  const res = await fetch(buildUrl('/api/meta/files'), { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to fetch files: ${res.status}`)
  const data = await res.json()
  return Array.isArray(data) ? data : (data.files ?? [])
}

export async function fetchMemoriesByFile(file: string): Promise<Memory[]> {
  const res = await fetch(buildUrl('/api/memories/by-file', { file }), { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to fetch memories by file: ${res.status}`)
  const data = await res.json()
  return Array.isArray(data) ? data : (data.memories ?? [])
}

export async function approveReview(
  id: string,
  editedTitle?: string,
  editedBody?: string,
): Promise<void> {
  const body: Record<string, string> = { status: 'approved' }
  if (editedTitle !== undefined) body.edited_title = editedTitle
  if (editedBody !== undefined) body.edited_body = editedBody
  const res = await fetch(buildUrl(`/api/review/${id}`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Failed to approve review: ${res.status}`)
}

export async function declineReview(id: string): Promise<void> {
  const res = await fetch(buildUrl(`/api/review/${id}`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'declined' }),
  })
  if (!res.ok) throw new Error(`Failed to decline review: ${res.status}`)
}

export async function batchReview(
  items: { id: string; action: 'approve' | 'decline' }[],
): Promise<void> {
  const res = await fetch(buildUrl('/api/review/batch'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  })
  if (!res.ok) throw new Error(`Failed to batch review: ${res.status}`)
}

export async function fetchHealth(): Promise<{ status: string }> {
  const res = await fetch(buildUrl('/api/meta/health'), { cache: 'no-store' })
  if (!res.ok) throw new Error('Health check failed')
  return res.json()
}
