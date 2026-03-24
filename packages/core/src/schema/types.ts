import type { memories, pendingReview, memoryFiles } from './sqlite.ts'

// Raw inferred types from schema (timestamps may be number | Date depending on adapter)
type RawMemory = typeof memories.$inferSelect
type RawNewMemory = typeof memories.$inferInsert
type RawPendingReview = typeof pendingReview.$inferSelect
type RawNewPendingReview = typeof pendingReview.$inferInsert

// Normalised runtime types — timestamps are always Date regardless of adapter
export interface Memory extends Omit<RawMemory, 'created_at' | 'updated_at' | 'deleted_at'> {
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

export interface NewMemory extends Omit<RawNewMemory, 'created_at' | 'updated_at' | 'deleted_at'> {
  created_at?: Date
  updated_at?: Date
  deleted_at?: Date | null
}

export interface PendingReview extends Omit<RawPendingReview, 'created_at'> {
  created_at: Date
}

export interface NewPendingReview extends Omit<RawNewPendingReview, 'created_at'> {
  created_at?: Date
}


export type MemoryFile = typeof memoryFiles.$inferSelect

// Normalise a raw DB row so timestamps are always Date objects.
// SQLite stores timestamps as integer ms; Postgres returns Date directly.
function toDate(val: number | Date | null | undefined): Date | null {
  if (val == null) return null
  if (val instanceof Date) return val
  return new Date(val as number)
}

function toDateRequired(val: number | Date | null | undefined): Date {
  const d = toDate(val)
  if (!d) return new Date(0)
  return d
}

function parseJsonArray(val: unknown): string[] {
  if (Array.isArray(val)) return val
  if (typeof val === 'string') {
    try { return JSON.parse(val) } catch { return [] }
  }
  return []
}

export function normaliseMemory(raw: RawMemory): Memory {
  return {
    ...raw,
    domain: parseJsonArray(raw.domain),
    facts: parseJsonArray(raw.facts),
    files: parseJsonArray(raw.files),
    tags: parseJsonArray(raw.tags),
    linked_memories: parseJsonArray(raw.linked_memories),
    created_at: toDateRequired(raw.created_at),
    updated_at: toDateRequired(raw.updated_at),
    deleted_at: toDate(raw.deleted_at),
  }
}

export function normalisePendingReview(raw: RawPendingReview): PendingReview {
  return {
    ...raw,
    domain: parseJsonArray(raw.domain),
    facts: parseJsonArray(raw.facts),
    files: parseJsonArray(raw.files),
    tags: parseJsonArray(raw.tags),
    created_at: toDateRequired(raw.created_at),
  }
}


export const DOMAINS = [
  'backend',
  'frontend',
  'mobile',
  'infrastructure',
  'database',
  'api',
  'product',
  'business',
  'ui-ux',
  'security',
  'performance',
  'testing',
  'documentation',
  'architecture',
] as const
export type Domain = (typeof DOMAINS)[number]

export const MEMORY_TYPES = [
  'decision',
  'discovery',
  'bugfix',
  'feature',
  'change',
  'refactor',
] as const
export type MemoryType = (typeof MEMORY_TYPES)[number]
