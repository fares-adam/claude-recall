import { eq, and, desc, sql } from 'drizzle-orm'
import type { SQLiteDB } from '../adapters/sqlite.ts'
import { sessions } from '../schema/sqlite.ts'
import type { NewSession, Session } from '../schema/types.ts'

// ─── Upsert ────────────────────────────────────────────────────────────────────

export async function upsertSession(db: SQLiteDB, data: NewSession): Promise<Session> {
  const existing = await getSession(db, data.id)

  if (existing) {
    return updateSession(db, data.id, data)
  }

  const row: NewSession = {
    ...data,
    started_at: data.started_at ?? new Date(),
  }

  await db.insert(sessions).values(row)

  const created = await getSession(db, data.id)
  if (!created) throw new Error(`Failed to create session: ${data.id}`)
  return created
}

// ─── Get ───────────────────────────────────────────────────────────────────────

export async function getSession(db: SQLiteDB, id: string): Promise<Session | null> {
  const rows = await db.select().from(sessions).where(eq(sessions.id, id)).limit(1)
  return rows[0] ?? null
}

// ─── Update ────────────────────────────────────────────────────────────────────

export async function updateSession(
  db: SQLiteDB,
  id: string,
  data: Partial<NewSession>,
): Promise<Session> {
  await db.update(sessions).set(data).where(eq(sessions.id, id))

  const updated = await getSession(db, id)
  if (!updated) throw new Error(`Session not found after update: ${id}`)
  return updated
}

// ─── List ──────────────────────────────────────────────────────────────────────

export async function listSessions(
  db: SQLiteDB,
  params: { project?: string; repo?: string; limit?: number; offset?: number },
): Promise<{ items: Session[]; total: number }> {
  const limit = params.limit ?? 20
  const offset = params.offset ?? 0
  const conditions = []

  if (params.project) conditions.push(eq(sessions.project, params.project))
  if (params.repo) conditions.push(eq(sessions.repo, params.repo))

  const where = conditions.length > 0 ? and(...conditions) : undefined

  const [items, countRows] = await Promise.all([
    db
      .select()
      .from(sessions)
      .where(where)
      .orderBy(desc(sessions.started_at))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(sessions)
      .where(where),
  ])

  const total = countRows[0]?.count ?? 0

  return { items, total }
}
