import { Hono } from 'hono'
import {
  listSessions,
  getSession,
  upsertSession,
  updateSession,
  isSQLiteDB,
  type AnyDB,
} from '@recall/core'
import type { NewSession } from '@recall/core'
import type { SQLiteDB } from '@recall/core'
import { notFound, validationError } from '../middleware/errors.ts'
import { parseIntParam } from '../utils.ts'

export function sessionsRouter(db: AnyDB) {
  const app = new Hono()

  if (!isSQLiteDB(db)) {
    return app.all('*', (c) => {
      return c.json({ error: 'Postgres adapter not yet supported for this route' }, 500)
    })
  }

  const sqliteDb = db as SQLiteDB

  // GET /api/sessions
  app.get('/', async (c) => {
    const query = c.req.query()

    const limit = parseIntParam(query['limit'], 20)
    const offset = parseIntParam(query['offset'], 0)

    const result = await listSessions(sqliteDb, {
      project: query['project'],
      repo: query['repo'],
      limit,
      offset,
    })
    return c.json(result)
  })

  // GET /api/sessions/:id
  app.get('/:id', async (c) => {
    const id = c.req.param('id')
    const session = await getSession(sqliteDb, id)

    if (!session) return notFound(c)

    return c.json(session)
  })

  // POST /api/sessions
  app.post('/', async (c) => {
    let body: NewSession
    try {
      body = await c.req.json<NewSession>()
    } catch {
      return validationError(c, 'Invalid JSON body')
    }

    if (!body.id) return validationError(c, 'id is required')

    const session = await upsertSession(sqliteDb, body)
    return c.json(session, 201)
  })

  // PUT /api/sessions/:id
  app.put('/:id', async (c) => {
    const id = c.req.param('id')

    let body: Partial<NewSession>
    try {
      body = await c.req.json<Partial<NewSession>>()
    } catch {
      return validationError(c, 'Invalid JSON body')
    }

    const existing = await getSession(sqliteDb, id)
    if (!existing) return notFound(c)

    const session = await updateSession(sqliteDb, id, body)
    return c.json(session)
  })

  return app
}
