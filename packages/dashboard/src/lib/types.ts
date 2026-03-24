export type MemoryType = 'decision' | 'discovery' | 'bugfix' | 'feature' | 'change' | 'refactor'
export type Domain =
  | 'backend'
  | 'frontend'
  | 'mobile'
  | 'infrastructure'
  | 'database'
  | 'api'
  | 'product'
  | 'business'
  | 'ui-ux'
  | 'security'
  | 'performance'
  | 'testing'
  | 'documentation'
  | 'architecture'

export interface Memory {
  id: string
  type: MemoryType
  domain?: Domain[]
  title: string
  subtitle?: string | null
  narrative: string
  facts?: string[]
  repo?: string
  files?: string[]
  tags?: string[]
  git_branch?: string
  confidence: 1 | 2 | 3
  linked_memories?: string[]
  created_at: string
  updated_at: string
  deleted_at?: string | null
  session_id?: string
}


export interface PendingReview {
  id: string
  session_id?: string
  type: MemoryType
  domain?: Domain[]
  title: string
  subtitle?: string | null
  narrative: string
  facts?: string[]
  tags?: string[]
  repo?: string
  files?: string[]
  git_branch?: string
  confidence?: 1 | 2 | 3
  status: 'pending' | 'approved' | 'declined'
  created_at: string
}

export interface Stats {
  memories: { total: number; byType: Record<string, number>; byDomain: Record<string, number> }
  pending: { total: number }
}
