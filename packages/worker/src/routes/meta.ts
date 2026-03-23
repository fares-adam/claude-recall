import { Hono } from 'hono'
import { sql } from 'drizzle-orm'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import type { AnyDB, SQLiteDB, PostgresDB } from '@recall/core'
import type { MemoryType } from '@recall/core'
import { MEMORY_TYPES } from '@recall/core'
import type { Database } from 'bun:sqlite'

const __dirname = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf-8'))

const START_TIME = Date.now()
const VERSION: string = pkg.version

// Detect SQLite vs Postgres DB
function isSQLiteDB(db: AnyDB): db is SQLiteDB {
  return '$client' in (db as object)
}

function getRawSQLiteClient(db: SQLiteDB): Database {
  return (db as unknown as { $client: Database }).$client
}

export function metaRouter(db: AnyDB, port: number) {
  const app = new Hono()

  // GET /api/health
  app.get('/health', (c) => {
    return c.json({
      status: 'ok',
      version: VERSION,
      uptime: Math.floor((Date.now() - START_TIME) / 1000),
      port,
    })
  })

  // GET /api/stats
  app.get('/stats', async (c) => {
    if (isSQLiteDB(db)) {
      return c.json(await getStatsSQLite(db))
    }
    return c.json(await getStatsPostgres(db as PostgresDB))
  })

  // GET /api/projects
  app.get('/projects', async (c) => {
    if (isSQLiteDB(db)) {
      const client = getRawSQLiteClient(db)
      const rows = client
        .query<{ project: string }, string[]>(
          `SELECT DISTINCT project FROM memories WHERE project IS NOT NULL AND deleted_at IS NULL ORDER BY project`,
        )
        .all()
      return c.json(rows.map((r) => r.project))
    }

    const pgDb = db as PostgresDB
    const rows = await pgDb.execute(
      sql`SELECT DISTINCT project FROM memories WHERE project IS NOT NULL AND deleted_at IS NULL ORDER BY project`,
    )
    return c.json((rows as unknown as Array<{ project: string }>).map((r) => r.project))
  })

  // GET /api/repos
  app.get('/repos', async (c) => {
    if (isSQLiteDB(db)) {
      const client = getRawSQLiteClient(db)
      const rows = client
        .query<{ repo: string }, string[]>(
          `SELECT DISTINCT repo FROM memories WHERE repo IS NOT NULL AND deleted_at IS NULL ORDER BY repo`,
        )
        .all()
      return c.json(rows.map((r) => r.repo))
    }

    const pgDb = db as PostgresDB
    const rows = await pgDb.execute(
      sql`SELECT DISTINCT repo FROM memories WHERE repo IS NOT NULL AND deleted_at IS NULL ORDER BY repo`,
    )
    return c.json((rows as unknown as Array<{ repo: string }>).map((r) => r.repo))
  })

  // GET /api/files
  app.get('/files', async (c) => {
    const repo = c.req.query('repo')

    if (isSQLiteDB(db)) {
      const client = getRawSQLiteClient(db)

      if (repo) {
        const rows = client
          .query<{ file_path: string; repo: string | null; count: number }, [string]>(
            `SELECT mf.file_path, mf.repo, COUNT(*) as count
             FROM memory_files mf
             INNER JOIN memories m ON m.id = mf.memory_id
             WHERE m.deleted_at IS NULL AND mf.repo = ?
             GROUP BY mf.file_path, mf.repo
             ORDER BY count DESC`,
          )
          .all(repo)
        return c.json(rows.map((r) => ({ filePath: r.file_path, repo: r.repo, count: r.count })))
      }

      const rows = client
        .query<{ file_path: string; repo: string | null; count: number }, string[]>(
          `SELECT mf.file_path, mf.repo, COUNT(*) as count
           FROM memory_files mf
           INNER JOIN memories m ON m.id = mf.memory_id
           WHERE m.deleted_at IS NULL
           GROUP BY mf.file_path, mf.repo
           ORDER BY count DESC`,
        )
        .all()
      return c.json(rows.map((r) => ({ filePath: r.file_path, repo: r.repo, count: r.count })))
    }

    const pgDb = db as PostgresDB
    const repoFilter = repo ? sql` AND mf.repo = ${repo}` : sql``
    const rows = await pgDb.execute(
      sql`SELECT mf.file_path, mf.repo, COUNT(*)::int as count
          FROM memory_files mf
          INNER JOIN memories m ON m.id = mf.memory_id
          WHERE m.deleted_at IS NULL${repoFilter}
          GROUP BY mf.file_path, mf.repo
          ORDER BY count DESC`,
    )
    return c.json(
      (rows as unknown as Array<{ file_path: string; repo: string | null; count: number }>).map(
        (r) => ({ filePath: r.file_path, repo: r.repo, count: r.count }),
      ),
    )
  })

  return app
}

async function getStatsSQLite(db: SQLiteDB) {
  const client = getRawSQLiteClient(db)

  // Total
  const totalRow = client
    .query<{ count: number }, string[]>(`SELECT COUNT(*) as count FROM memories WHERE deleted_at IS NULL`)
    .get()
  const total = totalRow?.count ?? 0

  // This week (last 7 days)
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  const weekRow = client
    .query<{ count: number }, [number]>(
      `SELECT COUNT(*) as count FROM memories WHERE deleted_at IS NULL AND created_at >= ?`,
    )
    .get(weekAgo)
  const thisWeek = weekRow?.count ?? 0

  // By type
  const typeRows = client
    .query<{ type: string; count: number }, string[]>(
      `SELECT type, COUNT(*) as count FROM memories WHERE deleted_at IS NULL GROUP BY type`,
    )
    .all()
  const byType = buildByType(typeRows)

  // By domain — JSON array in SQLite, use json_each to expand
  const domainRows = client
    .query<{ domain: string; count: number }, string[]>(
      `SELECT value as domain, COUNT(*) as count
       FROM memories, json_each(memories.domain)
       WHERE deleted_at IS NULL
       GROUP BY value ORDER BY count DESC`,
    )
    .all()
  const byDomain: Record<string, number> = {}
  for (const r of domainRows) byDomain[r.domain] = r.count

  // By repo
  const repoRows = client
    .query<{ repo: string; count: number }, string[]>(
      `SELECT repo, COUNT(*) as count FROM memories
       WHERE deleted_at IS NULL AND repo IS NOT NULL
       GROUP BY repo ORDER BY count DESC`,
    )
    .all()
  const byRepo: Record<string, number> = {}
  for (const r of repoRows) byRepo[r.repo] = r.count

  // Recent activity — last 30 days
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000
  const activityRows = client
    .query<{ date: string; count: number }, [number]>(
      `SELECT date(created_at / 1000, 'unixepoch') as date, COUNT(*) as count
       FROM memories
       WHERE deleted_at IS NULL AND created_at >= ?
       GROUP BY date ORDER BY date ASC`,
    )
    .all(thirtyDaysAgo)

  return { total, thisWeek, byType, byDomain, byRepo, recentActivity: activityRows }
}

async function getStatsPostgres(db: PostgresDB) {
  const [totalRows, weekRows, typeRows, domainRows, repoRows, activityRows] = await Promise.all([
    db.execute(sql`SELECT COUNT(*)::int as count FROM memories WHERE deleted_at IS NULL`),
    db.execute(
      sql`SELECT COUNT(*)::int as count FROM memories WHERE deleted_at IS NULL AND created_at >= NOW() - INTERVAL '7 days'`,
    ),
    db.execute(
      sql`SELECT type, COUNT(*)::int as count FROM memories WHERE deleted_at IS NULL GROUP BY type`,
    ),
    db.execute(
      sql`SELECT d.value as domain, COUNT(*)::int as count
          FROM memories m, jsonb_array_elements_text(m.domain) as d(value)
          WHERE m.deleted_at IS NULL
          GROUP BY d.value ORDER BY count DESC`,
    ),
    db.execute(
      sql`SELECT repo, COUNT(*)::int as count FROM memories
          WHERE deleted_at IS NULL AND repo IS NOT NULL
          GROUP BY repo ORDER BY count DESC`,
    ),
    db.execute(
      sql`SELECT to_char(created_at, 'YYYY-MM-DD') as date, COUNT(*)::int as count
          FROM memories
          WHERE deleted_at IS NULL AND created_at >= NOW() - INTERVAL '30 days'
          GROUP BY date ORDER BY date ASC`,
    ),
  ])

  const total = (totalRows as unknown as Array<{ count: number }>)[0]?.count ?? 0
  const thisWeek = (weekRows as unknown as Array<{ count: number }>)[0]?.count ?? 0
  const byType = buildByType(typeRows as unknown as Array<{ type: string; count: number }>)

  const byDomain: Record<string, number> = {}
  for (const r of domainRows as unknown as Array<{ domain: string; count: number }>) {
    byDomain[r.domain] = r.count
  }

  const byRepo: Record<string, number> = {}
  for (const r of repoRows as unknown as Array<{ repo: string; count: number }>) {
    byRepo[r.repo] = r.count
  }

  return {
    total,
    thisWeek,
    byType,
    byDomain,
    byRepo,
    recentActivity: activityRows as unknown as Array<{ date: string; count: number }>,
  }
}

function buildByType(rows: Array<{ type: string; count: number }>): Record<MemoryType, number> {
  const byType: Record<MemoryType, number> = {} as Record<MemoryType, number>
  for (const t of MEMORY_TYPES) byType[t] = 0
  for (const r of rows) {
    if (MEMORY_TYPES.includes(r.type as MemoryType)) {
      byType[r.type as MemoryType] = r.count
    }
  }
  return byType
}
