import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { formatMemory, workerFetch } from '../types.js'
import type { Memory } from '../types.js'

interface MemoryListResponse {
  items: Memory[]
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

      const [memoriesResult] = await Promise.all([
        workerFetch(memoriesUrl.toString()),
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
          parts.push(body.items.map(formatMemory).join('\n\n---\n\n'))
        }
      }

      return {
        content: [{ type: 'text', text: parts.join('\n') }],
      }
    },
  )
}
