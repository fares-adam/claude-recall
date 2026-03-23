import { eq, and, isNull } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import type { SQLiteDB } from '../adapters/sqlite.ts'
import { pendingReview, memories, memoryFiles } from '../schema/sqlite.ts'
import type { Memory, NewMemory, NewPendingReview, PendingReview } from '../schema/types.ts'

// ─── Insert ────────────────────────────────────────────────────────────────────

export async function insertPending(
  db: SQLiteDB,
  candidates: NewPendingReview[],
): Promise<PendingReview[]> {
  if (candidates.length === 0) return []

  const rows: NewPendingReview[] = candidates.map((c) => ({
    ...c,
    id: c.id ?? nanoid(),
    created_at: c.created_at ?? new Date(),
  }))

  await db.insert(pendingReview).values(rows)

  // Fetch back in insertion order
  const ids = rows.map((r) => r.id as string)
  const inserted: PendingReview[] = []
  for (const id of ids) {
    const rows2 = await db
      .select()
      .from(pendingReview)
      .where(eq(pendingReview.id, id))
      .limit(1)
    if (rows2[0]) inserted.push(rows2[0])
  }
  return inserted
}

// ─── Get Pending ───────────────────────────────────────────────────────────────

export async function getPendingReview(
  db: SQLiteDB,
  params: { project?: string; repo?: string; status?: 'pending' | 'approved' | 'declined' },
): Promise<PendingReview[]> {
  const conditions = []

  if (params.project) conditions.push(eq(pendingReview.project, params.project))
  if (params.repo) conditions.push(eq(pendingReview.repo, params.repo))

  const status = params.status ?? 'pending'
  conditions.push(eq(pendingReview.status, status))

  return db
    .select()
    .from(pendingReview)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(pendingReview.created_at)
}

// ─── Update Status ─────────────────────────────────────────────────────────────

export async function updatePendingStatus(
  db: SQLiteDB,
  id: string,
  status: 'approved' | 'declined',
  edits?: Partial<NewPendingReview>,
): Promise<PendingReview> {
  const updateData: Partial<NewPendingReview> = {
    ...edits,
    status,
  }

  await db.update(pendingReview).set(updateData).where(eq(pendingReview.id, id))

  const rows = await db.select().from(pendingReview).where(eq(pendingReview.id, id)).limit(1)
  if (!rows[0]) throw new Error(`Pending review not found: ${id}`)
  return rows[0]
}

// ─── Batch Process ─────────────────────────────────────────────────────────────

export async function batchProcessPending(
  db: SQLiteDB,
  approvals: Array<{ id: string; edits?: Partial<NewPendingReview> }>,
  declines: string[],
): Promise<{ saved: Memory[]; declined: number }> {
  const saved: Memory[] = []

  // Process approvals
  for (const { id, edits } of approvals) {
    const rows = await db
      .select()
      .from(pendingReview)
      .where(eq(pendingReview.id, id))
      .limit(1)

    const pending = rows[0]
    if (!pending) continue

    // Apply edits on top of pending data
    const merged = { ...pending, ...edits }

    // Create memory from pending
    const memoryId = nanoid()
    const now = new Date()

    const newMemory: NewMemory = {
      id: memoryId,
      type: (merged.type ?? 'decision') as NewMemory['type'],
      domain: merged.domain ?? [],
      title: merged.title,
      subtitle: merged.subtitle ?? null,
      narrative: merged.narrative,
      facts: merged.facts ?? [],
      project: merged.project ?? null,
      repo: merged.repo ?? null,
      files: merged.files ?? [],
      tags: merged.tags ?? [],
      git_branch: merged.git_branch ?? null,
      confidence: 2,
      linked_memories: [],
      session_id: merged.session_id ?? null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    }

    await db.insert(memories).values(newMemory)

    // Populate memory_files
    const fileList: string[] = Array.isArray(newMemory.files) ? newMemory.files : []
    if (fileList.length > 0) {
      await db.insert(memoryFiles).values(
        fileList.map((fp) => ({
          memory_id: memoryId,
          file_path: fp,
          repo: newMemory.repo ?? null,
        })),
      )
    }

    // Mark pending as approved
    await db
      .update(pendingReview)
      .set({ status: 'approved' })
      .where(eq(pendingReview.id, id))

    const memRows = await db
      .select()
      .from(memories)
      .where(eq(memories.id, memoryId))
      .limit(1)

    if (memRows[0]) saved.push(memRows[0])
  }

  // Process declines
  if (declines.length > 0) {
    for (const id of declines) {
      await db.update(pendingReview).set({ status: 'declined' }).where(eq(pendingReview.id, id))
    }
  }

  return { saved, declined: declines.length }
}
