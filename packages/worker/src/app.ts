import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { loadConfig, getDatabase, initDatabase } from '@recall/core'
import { memoriesRouter } from './routes/memories.ts'
import { reviewRouter } from './routes/review.ts'
import { sessionsRouter } from './routes/sessions.ts'
import { metaRouter } from './routes/meta.ts'
import { errorHandler, notFound } from './middleware/errors.ts'

export async function createApp() {
  const config = loadConfig()
  const adapter = await getDatabase(config)
  await initDatabase(adapter, config)

  const db = adapter.db

  const app = new Hono()

  app.use('*', cors())
  app.use('*', logger())

  // Mount routes
  app.route('/api/memories', memoriesRouter(db))
  app.route('/api/review', reviewRouter(db))
  app.route('/api/sessions', sessionsRouter(db))
  app.route('/api', metaRouter(db, config.workerPort))

  // Global 404 handler
  app.notFound(notFound)

  // Global error handler
  app.onError(errorHandler)

  return { app, adapter }
}
