import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { formatMemory, workerFetch } from '../types.js'
import type { Memory, Session } from '../types.js'

interface MemoryListResponse {
  items: Memory[]
  total: number
}

interface SessionListResponse {
  items: Session[]
  total: number
}

export function registerContextTools(server: McpServer, workerUrl: string): void {
  server.tool(
    'recall_context',
    'Get recent memories and last session context for session start injection. Call this at the beginning of each session.',
    {
      project: z.string().optional().describe('Filter by project'),
      repo: z.string().optional().describe('Filter by repository'),
      branch: z.string().optional().describe('Filter by git branch'),
      limit: z.number().int().positive().optional().describe('Number of recent memories to fetch (default 10)'),
    },
    async ({ project, repo, branch, limit }) => {
      // 1. Fetch recent memories
      const memoriesUrl = new URL(`${workerUrl}/api/memories`)
      if (repo) memoriesUrl.searchParams.set('repo', repo)
      if (branch) memoriesUrl.searchParams.set('branch', branch)
      if (project) memoriesUrl.searchParams.set('project', project)
      memoriesUrl.searchParams.set('limit', String(limit ?? 10))

      // 2. Fetch last session
      const sessionsUrl = new URL(`${workerUrl}/api/sessions`)
      if (repo) sessionsUrl.searchParams.set('repo', repo)
      sessionsUrl.searchParams.set('limit', '1')

      const [memoriesResult, sessionsResult] = await Promise.all([
        workerFetch(memoriesUrl.toString()),
        workerFetch(sessionsUrl.toString()),
      ])

      const parts: string[] = []

      // Recent memories section
      parts.push('## Recent Memories')
      if (!memoriesResult.ok) {
        parts.push(`*(Error fetching memories: ${memoriesResult.error})*`)
      } else {
        const body = memoriesResult.data as MemoryListResponse
        if (!body.items || body.items.length === 0) {
          parts.push('*No memories yet.*')
        } else {
          for (const m of body.items) {
            const domains = Array.isArray(m.domain) ? m.domain.join(', ') : ''
            parts.push(`**[${m.type}] ${m.title}** (${domains})\n${m.narrative}\n`)
          }
        }
      }

      // Last session section
      parts.push('\n## Last Session')
      if (!sessionsResult.ok) {
        parts.push(`*(Error fetching sessions: ${sessionsResult.error})*`)
      } else {
        const body = sessionsResult.data as SessionListResponse
        const lastSession = body?.items?.[0]
        if (!lastSession) {
          parts.push('*No previous session found.*')
        } else {
          const lines: string[] = []
          if (lastSession.session_goal) lines.push(`**Goal:** ${lastSession.session_goal}`)
          if (lastSession.summary) lines.push(`**Summary:** ${lastSession.summary}`)
          if (lastSession.repo) lines.push(`**Repo:** ${lastSession.repo}`)
          if (lastSession.git_branch) lines.push(`**Branch:** ${lastSession.git_branch}`)
          if (lastSession.memories_saved) {
            lines.push(`**Memories saved:** ${lastSession.memories_saved}`)
          }
          if (lastSession.started_at) {
            lines.push(`**Date:** ${new Date(lastSession.started_at).toLocaleDateString()}`)
          }
          parts.push(lines.length > 0 ? lines.join('\n') : '*No session details available.*')
        }
      }

      return {
        content: [{ type: 'text', text: parts.join('\n') }],
      }
    },
  )
}
