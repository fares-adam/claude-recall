import { drizzle } from 'drizzle-orm/postgres-js'
import type { RecallConfig } from '../config.ts'
import * as schema from '../schema/postgres.ts'

export type PostgresDB = ReturnType<typeof drizzle<typeof schema>>

export interface PostgresAdapter {
  db: PostgresDB
  close(): Promise<void>
}

export async function createPostgresAdapter(config: RecallConfig): Promise<PostgresAdapter> {
  if (!config.databaseUrl) {
    throw new Error('Postgres adapter requires config.databaseUrl (DATABASE_URL env var)')
  }

  // Dynamic import so postgres.js is optional
  const postgres = (await import('postgres')).default
  const client = postgres(config.databaseUrl)
  const db = drizzle(client, { schema })

  return {
    db,
    async close() {
      await client.end()
    },
  }
}
