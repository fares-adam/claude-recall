import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'

export const memories = sqliteTable('memories', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  type: text('type', {
    enum: ['decision', 'discovery', 'bugfix', 'feature', 'change', 'refactor'],
  }).notNull(),
  domain: text('domain', { mode: 'json' }).$type<string[]>().default([]),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  narrative: text('narrative').notNull(),
  facts: text('facts', { mode: 'json' }).$type<string[]>().default([]),
  project: text('project'),
  repo: text('repo'),
  files: text('files', { mode: 'json' }).$type<string[]>().default([]),
  tags: text('tags', { mode: 'json' }).$type<string[]>().default([]),
  git_branch: text('git_branch'),
  confidence: integer('confidence').default(2),
  linked_memories: text('linked_memories', { mode: 'json' }).$type<string[]>().default([]),
  session_id: text('session_id'),
  created_at: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updated_at: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  deleted_at: integer('deleted_at', { mode: 'timestamp_ms' }),
})

export const pendingReview = sqliteTable('pending_review', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  session_id: text('session_id'),
  type: text('type', {
    enum: ['decision', 'discovery', 'bugfix', 'feature', 'change', 'refactor'],
  }),
  domain: text('domain', { mode: 'json' }).$type<string[]>().default([]),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  narrative: text('narrative').notNull(),
  facts: text('facts', { mode: 'json' }).$type<string[]>().default([]),
  project: text('project'),
  repo: text('repo'),
  files: text('files', { mode: 'json' }).$type<string[]>().default([]),
  tags: text('tags', { mode: 'json' }).$type<string[]>().default([]),
  git_branch: text('git_branch'),
  status: text('status', { enum: ['pending', 'approved', 'declined'] }).default('pending'),
  created_at: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  project: text('project'),
  repo: text('repo'),
  git_branch: text('git_branch'),
  session_goal: text('session_goal'),
  domain_focus: text('domain_focus', { mode: 'json' }).$type<string[]>().default([]),
  summary: text('summary'),
  prompt_count: integer('prompt_count').default(0),
  memories_saved: integer('memories_saved').default(0),
  files_touched: text('files_touched', { mode: 'json' }).$type<string[]>().default([]),
  started_at: integer('started_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  ended_at: integer('ended_at', { mode: 'timestamp_ms' }),
})

export const memoryFiles = sqliteTable(
  'memory_files',
  {
    memory_id: text('memory_id').notNull().references(() => memories.id, { onDelete: 'cascade' }),
    file_path: text('file_path').notNull(),
    repo: text('repo'),
  },
  // composite PK defined via raw SQL in init.ts since drizzle sqlite doesn't support multi-col PK inline
)
