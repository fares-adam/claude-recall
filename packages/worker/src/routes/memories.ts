import { Hono } from 'hono'
import {
  searchMemories,
  getMemoriesByFile,
  getMemoriesByFolder,
  getMemory,
  getLinkedMemories,
  insertMemory,
  updateMemory,
  softDeleteMemory,
  getDomainSummary,
  MEMORY_TYPES,
  type AnyDB,
  type SearchParams,
} from '@recall/core'
import type { NewMemory } from '@recall/core'
import { notFound, validationError } from '../middleware/errors.ts'
import { parseIntParam } from '../utils.ts'

export function memoriesRouter(db: AnyDB) {
  const app = new Hono()

  // GET /api/memories
  app.get('/', async (c) => {
    const query = c.req.query()

    if (query['type'] !== undefined && !(MEMORY_TYPES as readonly string[]).includes(query['type'])) {
      return validationError(c, `type must be one of: ${MEMORY_TYPES.join(', ')}`)
    }

    const params: SearchParams = {
      q: query['q'],
      type: query['type'] as SearchParams['type'],
      domain: query['domain'],
      repo: query['repo'],
      project: query['project'],
      tag: query['tag'],
      branch: query['branch'],
      file: query['file'],
      limit: parseIntParam(query['limit'], 50),
      offset: parseIntParam(query['offset'], 0),
      confidence: query['confidence'] !== undefined ? parseIntParam(query['confidence'], 0) : undefined,
    }

    const result = await searchMemories(db, params)
    return c.json({
      items: result.items,
      total: result.total,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    })
  })

  // GET /api/memories/summary — domain × repo counts for sidebar navigation
  app.get('/summary', async (c) => {
    const rows = await getDomainSummary(db)
    return c.json(rows)
  })

  // GET /api/memories/by-folder?path=src/foo/&repo=product-services
  app.get('/by-folder', async (c) => {
    const path = c.req.query('path')
    const repo = c.req.query('repo')

    if (!path) {
      return validationError(c, 'path query parameter is required')
    }

    const memories = await getMemoriesByFolder(db, path, repo)
    return c.json(memories)
  })

  // GET /api/memories/by-file
  app.get('/by-file', async (c) => {
    const path = c.req.query('path')
    const repo = c.req.query('repo')

    if (!path) {
      return validationError(c, 'path query parameter is required')
    }

    const memories = await getMemoriesByFile(db, path, repo)
    return c.json(memories)
  })

  // GET /api/memories/:id
  app.get('/:id', async (c) => {
    const id = c.req.param('id')
    const memory = await getMemory(db, id)

    if (!memory) {
      return notFound(c)
    }

    return c.json(memory)
  })

  // GET /api/memories/:id/linked
  app.get('/:id/linked', async (c) => {
    const id = c.req.param('id')
    const linked = await getLinkedMemories(db, id)
    return c.json(linked)
  })

  // POST /api/memories
  app.post('/', async (c) => {
    let body: Partial<NewMemory>
    try {
      body = await c.req.json<Partial<NewMemory>>()
    } catch {
      return validationError(c, 'Invalid JSON body')
    }

    if (!body.type) return validationError(c, 'type is required')
    if (!(MEMORY_TYPES as readonly string[]).includes(body.type)) {
      return validationError(c, `type must be one of: ${MEMORY_TYPES.join(', ')}`)
    }
    if (!body.title) return validationError(c, 'title is required')
    if (!body.narrative) return validationError(c, 'narrative is required')

    const memory = await insertMemory(db, body as NewMemory)
    return c.json(memory, 201)
  })

  // PUT /api/memories/:id
  app.put('/:id', async (c) => {
    const id = c.req.param('id')

    let body: Partial<NewMemory>
    try {
      body = await c.req.json<Partial<NewMemory>>()
    } catch {
      return validationError(c, 'Invalid JSON body')
    }

    const existing = await getMemory(db, id)
    if (!existing) return notFound(c)

    const memory = await updateMemory(db, id, body)
    return c.json(memory)
  })

  // DELETE /api/memories/:id
  app.delete('/:id', async (c) => {
    const id = c.req.param('id')

    const existing = await getMemory(db, id)
    if (!existing) return notFound(c)

    await softDeleteMemory(db, id)
    return c.json({ success: true })
  })

  return app
}
