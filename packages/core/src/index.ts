// Config
export { loadConfig, saveConfig } from './config.ts'
export type { RecallConfig } from './config.ts'

// Schema — SQLite (canonical)
export { memories, pendingReview, sessions, memoryFiles } from './schema/sqlite.ts'

// Schema — Postgres
export {
  memories as pgMemories,
  pendingReview as pgPendingReview,
  sessions as pgSessions,
  memoryFiles as pgMemoryFiles,
} from './schema/postgres.ts'

// Types
export type {
  Memory,
  NewMemory,
  PendingReview,
  NewPendingReview,
  Session,
  NewSession,
  MemoryFile,
  Domain,
  MemoryType,
} from './schema/types.ts'
export { DOMAINS, MEMORY_TYPES, normaliseMemory, normalisePendingReview, normaliseSession } from './schema/types.ts'

// Adapters
export { getDatabase } from './adapters/index.ts'
export { createSQLiteAdapter, isSQLiteDB } from './adapters/sqlite.ts'
export { createPostgresAdapter } from './adapters/postgres.ts'
export type { DatabaseAdapter, SQLiteAdapter, SQLiteDB, PostgresAdapter, PostgresDB } from './adapters/index.ts'

// Init
export { initDatabase } from './init.ts'

// Operations — memories
export {
  insertMemory,
  getMemory,
  updateMemory,
  softDeleteMemory,
  searchMemories,
  getMemoriesByFile,
  getLinkedMemories,
  getRecentMemories,
} from './operations/memories.ts'
export type { SearchParams, AnyDB } from './operations/memories.ts'

// Operations — pending
export {
  insertPending,
  getPendingReview,
  updatePendingStatus,
  batchProcessPending,
} from './operations/pending.ts'

// Operations — sessions
export {
  upsertSession,
  getSession,
  updateSession,
  listSessions,
} from './operations/sessions.ts'
