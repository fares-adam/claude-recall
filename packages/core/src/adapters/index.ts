import { loadConfig, type RecallConfig } from '../config.ts'
import { createSQLiteAdapter, type SQLiteAdapter } from './sqlite.ts'
import { createPostgresAdapter, type PostgresAdapter } from './postgres.ts'

export type { SQLiteAdapter, SQLiteDB } from './sqlite.ts'
export type { PostgresAdapter, PostgresDB } from './postgres.ts'

export type DatabaseAdapter = SQLiteAdapter | PostgresAdapter

export async function getDatabase(config?: RecallConfig): Promise<DatabaseAdapter> {
  const resolvedConfig = config ?? loadConfig()

  if (resolvedConfig.dbAdapter === 'postgres') {
    return createPostgresAdapter(resolvedConfig)
  }

  return createSQLiteAdapter(resolvedConfig)
}
