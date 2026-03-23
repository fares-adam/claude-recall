import { eq, and, isNull, inArray, desc, sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import type { Database } from 'bun:sqlite'
import type { SQLiteDB } from '../adapters/sqlite.ts'
import type { PostgresDB } from '../adapters/postgres.ts'
import { memories, memoryFiles } from '../schema/sqlite.ts'
import type { Memory, NewMemory, MemoryType } from '../schema/types.ts'

type AnyDB = SQLiteDB | PostgresDB

export interface SearchParams {
  q?: string
  type?: MemoryType
  domain?: string
  repo?: string
  project?: string
  tag?: string
  branch?: string
  confidence?: number
  file?: string
  limit?: number
  offset?: number
}

// Drizzle bun-sqlite exposes the raw Database via $client
function getRawClient(db: SQLiteDB): Database {
  return (db as unknown as { $client: Database }).$client
}

function isPostgresDB(db: AnyDB): boolean {
  // Postgres drizzle uses postgres-js; check for absence of $client (bun:sqlite specific)
  return !('$client' in (db as object))
}

// ─── Insert ────────────────────────────────────────────────────────────────────

export async function insertMemory(db: SQLiteDB, data: NewMemory): Promise<Memory> {
  const id = data.id ?? nanoid()
  const now = new Date()

  const row: NewMemory = {
    ...data,
    id,
    created_at: data.created_at ?? now,
    updated_at: data.updated_at ?? now,
  }

  await db.insert(memories).values(row)

  // Populate memory_files junction table
  const fileList: string[] = Array.isArray(row.files) ? row.files : []
  if (fileList.length > 0) {
    await db.insert(memoryFiles).values(
      fileList.map((fp) => ({
        memory_id: id,
        file_path: fp,
        repo: row.repo ?? null,
      })),
    )
  }

  const inserted = await getMemory(db, id)
  if (!inserted) throw new Error(`Failed to retrieve inserted memory: ${id}`)
  return inserted
}

// ─── Get ───────────────────────────────────────────────────────────────────────

export async function getMemory(db: SQLiteDB, id: string): Promise<Memory | null> {
  const rows = await db.select().from(memories).where(eq(memories.id, id)).limit(1)
  return rows[0] ?? null
}

// ─── Update ────────────────────────────────────────────────────────────────────

export async function updateMemory(
  db: SQLiteDB,
  id: string,
  data: Partial<NewMemory>,
): Promise<Memory> {
  const now = new Date()
  await db
    .update(memories)
    .set({ ...data, updated_at: now })
    .where(eq(memories.id, id))

  // Sync memory_files if files changed
  if (data.files !== undefined) {
    await db.delete(memoryFiles).where(eq(memoryFiles.memory_id, id))
    const fileList: string[] = Array.isArray(data.files) ? data.files : []
    if (fileList.length > 0) {
      const repoRows = await db
        .select({ repo: memories.repo })
        .from(memories)
        .where(eq(memories.id, id))
        .limit(1)
      const repo = repoRows[0]?.repo ?? null
      await db.insert(memoryFiles).values(
        fileList.map((fp) => ({ memory_id: id, file_path: fp, repo })),
      )
    }
  }

  const updated = await getMemory(db, id)
  if (!updated) throw new Error(`Memory not found after update: ${id}`)
  return updated
}

// ─── Soft Delete ───────────────────────────────────────────────────────────────

export async function softDeleteMemory(db: SQLiteDB, id: string): Promise<void> {
  await db.update(memories).set({ deleted_at: new Date() }).where(eq(memories.id, id))
}

// ─── Search ────────────────────────────────────────────────────────────────────

export async function searchMemories(
  db: SQLiteDB,
  params: SearchParams,
): Promise<{ items: Memory[]; total: number }> {
  const limit = params.limit ?? 20
  const offset = params.offset ?? 0

  if (isPostgresDB(db as AnyDB)) {
    return searchMemoriesPostgres(db as unknown as PostgresDB, params, limit, offset)
  }

  return searchMemoriesSQLite(db, params, limit, offset)
}

async function searchMemoriesSQLite(
  db: SQLiteDB,
  params: SearchParams,
  limit: number,
  offset: number,
): Promise<{ items: Memory[]; total: number }> {
  const client = getRawClient(db)

  const posBindings: (string | number)[] = []
  const posConditions: string[] = ['m.deleted_at IS NULL']
  let fromClause = 'FROM memories m'

  if (params.file) {
    fromClause += ` INNER JOIN memory_files mf ON mf.memory_id = m.id AND mf.file_path = ?`
    posBindings.push(params.file)
  }

  if (params.type) {
    posConditions.push(`m.type = ?`)
    posBindings.push(params.type)
  }
  if (params.repo) {
    posConditions.push(`m.repo = ?`)
    posBindings.push(params.repo)
  }
  if (params.project) {
    posConditions.push(`m.project = ?`)
    posBindings.push(params.project)
  }
  if (params.branch) {
    posConditions.push(`m.git_branch = ?`)
    posBindings.push(params.branch)
  }
  if (params.confidence !== undefined) {
    posConditions.push(`m.confidence = ?`)
    posBindings.push(params.confidence)
  }
  if (params.domain) {
    posConditions.push(`m.domain LIKE ?`)
    posBindings.push(`%"${params.domain}"%`)
  }
  if (params.tag) {
    posConditions.push(`m.tags LIKE ?`)
    posBindings.push(`%"${params.tag}"%`)
  }

  const whereClause = `WHERE ${posConditions.join(' AND ')}`

  if (params.q) {
    // FTS5 search via bun:sqlite raw queries
    const ftsFrom = fromClause + ` INNER JOIN memories_fts fts ON fts.rowid = m.rowid`
    const ftsWhere = `${whereClause} AND memories_fts MATCH ?`

    const selectSQL = `SELECT m.* ${ftsFrom} ${ftsWhere} ORDER BY rank LIMIT ? OFFSET ?`
    const countSQL = `SELECT COUNT(*) as count ${ftsFrom} ${ftsWhere}`

    const selectBindings: (string | number)[] = [...posBindings, params.q, limit, offset]
    const countBindings: (string | number)[] = [...posBindings, params.q]

    const rows = client
      .query<Record<string, unknown>, (string | number)[]>(selectSQL)
      .all(selectBindings) as Memory[]
    const countRow = client
      .query<{ count: number }, (string | number)[]>(countSQL)
      .all(countBindings)
    const total = (countRow[0] as { count: number } | undefined)?.count ?? 0

    return { items: rows, total }
  }

  // Non-FTS path
  const selectSQL = `SELECT m.* ${fromClause} ${whereClause} ORDER BY m.created_at DESC LIMIT ? OFFSET ?`
  const countSQL = `SELECT COUNT(*) as count ${fromClause} ${whereClause}`

  const rows = client
    .query<Record<string, unknown>, (string | number)[]>(selectSQL)
    .all([...posBindings, limit, offset]) as Memory[]
  const countRow = client
    .query<{ count: number }, (string | number)[]>(countSQL)
    .all(posBindings)
  const total = (countRow[0] as { count: number } | undefined)?.count ?? 0

  return { items: rows, total }
}

async function searchMemoriesPostgres(
  db: PostgresDB,
  params: SearchParams,
  limit: number,
  offset: number,
): Promise<{ items: Memory[]; total: number }> {
  const conditions = ['m.deleted_at IS NULL']

  if (params.type) conditions.push(`m.type = '${params.type.replace(/'/g, "''")}'`)
  if (params.repo) conditions.push(`m.repo = '${params.repo.replace(/'/g, "''")}'`)
  if (params.project) conditions.push(`m.project = '${params.project.replace(/'/g, "''")}'`)
  if (params.branch) conditions.push(`m.git_branch = '${params.branch.replace(/'/g, "''")}'`)
  if (params.confidence !== undefined) conditions.push(`m.confidence = ${params.confidence}`)
  if (params.domain) conditions.push(`m.domain ? '${params.domain.replace(/'/g, "''")}'`)
  if (params.tag) conditions.push(`m.tags ? '${params.tag.replace(/'/g, "''")}'`)
  if (params.q) {
    const escaped = params.q.replace(/'/g, "''")
    conditions.push(
      `(m.title ILIKE '%${escaped}%' OR m.narrative ILIKE '%${escaped}%' OR m.subtitle ILIKE '%${escaped}%')`,
    )
  }

  let from = 'FROM memories m'
  if (params.file) {
    const escaped = params.file.replace(/'/g, "''")
    from += ` INNER JOIN memory_files mf ON mf.memory_id = m.id AND mf.file_path = '${escaped}'`
  }

  const where = `WHERE ${conditions.join(' AND ')}`
  const selectQuery = `SELECT m.* ${from} ${where} ORDER BY m.created_at DESC LIMIT ${limit} OFFSET ${offset}`
  const countQuery = `SELECT COUNT(*)::int as count ${from} ${where}`

  const [rows, countRows] = await Promise.all([
    db.execute(sql.raw(selectQuery)),
    db.execute(sql.raw(countQuery)),
  ])

  return {
    items: rows as unknown as Memory[],
    total: (countRows[0] as { count: number } | undefined)?.count ?? 0,
  }
}

// ─── File Lookup ───────────────────────────────────────────────────────────────

export async function getMemoriesByFile(
  db: SQLiteDB,
  filePath: string,
  repo?: string,
): Promise<Memory[]> {
  const client = getRawClient(db)

  if (repo) {
    return client
      .query<Memory, [string, string]>(
        `SELECT m.* FROM memories m
         INNER JOIN memory_files mf ON mf.memory_id = m.id
         WHERE mf.file_path = ? AND mf.repo = ? AND m.deleted_at IS NULL
         ORDER BY m.created_at DESC`,
      )
      .all([filePath, repo])
  }

  return client
    .query<Memory, [string]>(
      `SELECT m.* FROM memories m
       INNER JOIN memory_files mf ON mf.memory_id = m.id
       WHERE mf.file_path = ? AND m.deleted_at IS NULL
       ORDER BY m.created_at DESC`,
    )
    .all([filePath])
}

// ─── Linked Memories ──────────────────────────────────────────────────────────

export async function getLinkedMemories(db: SQLiteDB, id: string): Promise<Memory[]> {
  const source = await getMemory(db, id)
  if (!source) return []

  const linked: string[] = Array.isArray(source.linked_memories) ? source.linked_memories : []
  if (linked.length === 0) return []

  return db
    .select()
    .from(memories)
    .where(and(inArray(memories.id, linked), isNull(memories.deleted_at)))
}

// ─── Recent ────────────────────────────────────────────────────────────────────

export async function getRecentMemories(
  db: SQLiteDB,
  params: { project?: string; repo?: string; limit?: number },
): Promise<Memory[]> {
  const limit = params.limit ?? 10
  const conditions = [isNull(memories.deleted_at)]

  if (params.project) conditions.push(eq(memories.project, params.project))
  if (params.repo) conditions.push(eq(memories.repo, params.repo))

  return db
    .select()
    .from(memories)
    .where(and(...conditions))
    .orderBy(desc(memories.created_at))
    .limit(limit)
}
