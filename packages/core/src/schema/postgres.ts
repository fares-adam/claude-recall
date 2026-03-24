import { pgTable, text, integer, timestamp, jsonb, primaryKey } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'

export const memories = pgTable('memories', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  type: text('type', {
    enum: ['decision', 'discovery', 'bugfix', 'feature', 'change', 'refactor'],
  }).notNull(),
  domain: jsonb('domain').$type<string[]>().default([]),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  narrative: text('narrative').notNull(),
  facts: jsonb('facts').$type<string[]>().default([]),
  project: text('project'),
  repo: text('repo'),
  files: jsonb('files').$type<string[]>().default([]),
  tags: jsonb('tags').$type<string[]>().default([]),
  git_branch: text('git_branch'),
  confidence: integer('confidence').default(2),
  linked_memories: jsonb('linked_memories').$type<string[]>().default([]),
  session_id: text('session_id'),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .default(sql`now()`),
  updated_at: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .default(sql`now()`),
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
})

export const pendingReview = pgTable('pending_review', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  session_id: text('session_id'),
  type: text('type', {
    enum: ['decision', 'discovery', 'bugfix', 'feature', 'change', 'refactor'],
  }),
  domain: jsonb('domain').$type<string[]>().default([]),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  narrative: text('narrative').notNull(),
  facts: jsonb('facts').$type<string[]>().default([]),
  project: text('project'),
  repo: text('repo'),
  files: jsonb('files').$type<string[]>().default([]),
  tags: jsonb('tags').$type<string[]>().default([]),
  git_branch: text('git_branch'),
  status: text('status', { enum: ['pending', 'approved', 'declined'] }).default('pending'),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .default(sql`now()`),
})


export const memoryFiles = pgTable(
  'memory_files',
  {
    memory_id: text('memory_id')
      .notNull()
      .references(() => memories.id, { onDelete: 'cascade' }),
    file_path: text('file_path').notNull(),
    repo: text('repo'),
  },
  (table) => [primaryKey({ columns: [table.memory_id, table.file_path] })],
)
