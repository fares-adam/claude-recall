import type { Context, Next } from 'hono'

export function notFound(c: Context) {
  return c.json({ error: 'Not found', code: 'NOT_FOUND' }, 404)
}

export function validationError(c: Context, message: string) {
  return c.json({ error: message, code: 'VALIDATION_ERROR' }, 400)
}

export async function errorHandler(err: Error, c: Context) {
  console.error('[recall worker] Unhandled error:', err)
  return c.json({ error: 'Internal server error', code: 'INTERNAL_ERROR' }, 500)
}
