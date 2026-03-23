import type { memories, pendingReview, sessions, memoryFiles } from './sqlite.ts'

export type Memory = typeof memories.$inferSelect
export type NewMemory = typeof memories.$inferInsert
export type PendingReview = typeof pendingReview.$inferSelect
export type NewPendingReview = typeof pendingReview.$inferInsert
export type Session = typeof sessions.$inferSelect
export type NewSession = typeof sessions.$inferInsert
export type MemoryFile = typeof memoryFiles.$inferSelect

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
