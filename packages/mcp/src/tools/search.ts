import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { formatMemory, workerFetch, MEMORY_TYPE_VALUES } from '../types.js'
import type { Memory } from '../types.js'

interface MemoryListResponse {
  items: Memory[]
  total: number
}

function buildMemoryUrl(base: string, params: Record<string, string | number | undefined>): string {
  const url = new URL(`${base}/api/memories`)
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      url.searchParams.set(key, String(val))
    }
  }
  return url.toString()
}

function formatMemoryList(items: Memory[]): string {
  if (items.length === 0) return 'No memories found.'
  return items.map(formatMemory).join('\n\n---\n\n')
}

export function registerSearchTools(server: McpServer, workerUrl: string): void {
  // recall_search
  server.tool(
    'recall_search',
    'Full-text search over memories. Use when you know a keyword, topic, or concept to search for. For file-specific context use recall_by_file; for session start use recall_context.',
    {
      query: z.string().describe('Search query text'),
      type: z.enum(MEMORY_TYPE_VALUES).optional().describe('Filter by memory type'),
      repo: z.string().optional().describe('Filter by repository'),
      project: z.string().optional().describe('Filter by project'),
      tag: z.string().optional().describe('Filter by tag'),
      domain: z.string().optional().describe('Filter by domain'),
      limit: z.number().int().positive().optional().describe('Max results (default 20)'),
    },
    async ({ query, type, repo, project, tag, domain, limit }) => {
      const url = buildMemoryUrl(workerUrl, {
        q: query,
        type,
        repo,
        project,
        tag,
        domain,
        limit: limit ?? 20,
      })

      const result = await workerFetch(url)
      if (!result.ok) {
        return { content: [{ type: 'text', text: `Error: ${result.error}` }] }
      }

      const body = result.data as MemoryListResponse
      return {
        content: [{ type: 'text', text: formatMemoryList(body.items) }],
      }
    },
  )

  // recall_get
  server.tool(
    'recall_get',
    'Fetch one or more memories by ID.',
    {
      ids: z.array(z.string()).min(1).describe('Array of memory IDs to fetch'),
    },
    async ({ ids }) => {
      const results: string[] = []

      for (const id of ids) {
        const result = await workerFetch(`${workerUrl}/api/memories/${encodeURIComponent(id)}`)
        if (!result.ok) {
          results.push(`❌ Memory ${id}: ${result.error}`)
        } else {
          results.push(formatMemory(result.data as Memory))
        }
      }

      return {
        content: [{ type: 'text', text: results.join('\n\n---\n\n') }],
      }
    },
  )

  // recall_recent
  server.tool(
    'recall_recent',
    'Get the most recently saved memories, newest first. Use to quickly see what was worked on last.',
    {
      project: z.string().optional().describe('Filter by project'),
      repo: z.string().optional().describe('Filter by repository'),
      limit: z.number().int().positive().optional().describe('Max results (default 10)'),
    },
    async ({ project, repo, limit }) => {
      const url = buildMemoryUrl(workerUrl, {
        project,
        repo,
        limit: limit ?? 10,
        sort: 'created_at',
        order: 'desc',
      })

      const result = await workerFetch(url)
      if (!result.ok) {
        return { content: [{ type: 'text', text: `Error: ${result.error}` }] }
      }

      const body = result.data as MemoryListResponse
      return {
        content: [{ type: 'text', text: formatMemoryList(body.items) }],
      }
    },
  )

  // recall_by_file
  server.tool(
    'recall_by_file',
    'Get all memories associated with a specific file. Use when opening or working on a file to surface its history.',
    {
      path: z.string().describe('File path to look up memories for'),
      repo: z.string().optional().describe('Repository name for scoping'),
    },
    async ({ path, repo }) => {
      const url = new URL(`${workerUrl}/api/memories/by-file`)
      url.searchParams.set('path', path)
      if (repo) url.searchParams.set('repo', repo)

      const result = await workerFetch(url.toString())
      if (!result.ok) {
        return { content: [{ type: 'text', text: `Error: ${result.error}` }] }
      }

      const items = result.data as Memory[]
      if (!Array.isArray(items) || items.length === 0) {
        return {
          content: [{ type: 'text', text: `No memories found for ${path}` }],
        }
      }

      return {
        content: [{ type: 'text', text: formatMemoryList(items) }],
      }
    },
  )

  // recall_by_tag
  server.tool(
    'recall_by_tag',
    'Get memories matching given tags.',
    {
      tags: z.array(z.string()).min(1).describe('Tags to search for'),
    },
    async ({ tags }) => {
      const seen = new Set<string>()
      const merged: Memory[] = []
      const errors: string[] = []

      for (const tag of tags) {
        const url = buildMemoryUrl(workerUrl, { tag, limit: 50 })
        const result = await workerFetch(url)
        if (!result.ok) {
          errors.push(`⚠️ Could not fetch tag '${tag}': ${result.error}`)
          continue
        }

        const body = result.data as MemoryListResponse
        for (const m of body.items) {
          if (!seen.has(m.id)) {
            seen.add(m.id)
            merged.push(m)
          }
        }
      }

      const parts: string[] = [formatMemoryList(merged)]
      if (errors.length > 0) {
        parts.push(errors.join('\n'))
      }

      return {
        content: [{ type: 'text', text: parts.join('\n\n') }],
      }
    },
  )

  // recall_linked
  server.tool(
    'recall_linked',
    'Get memories linked to a given memory.',
    {
      id: z.string().describe('Memory ID to get linked memories for'),
    },
    async ({ id }) => {
      const result = await workerFetch(
        `${workerUrl}/api/memories/${encodeURIComponent(id)}/linked`,
      )
      if (!result.ok) {
        return { content: [{ type: 'text', text: `Error: ${result.error}` }] }
      }

      const items = result.data as Memory[]
      if (!Array.isArray(items) || items.length === 0) {
        return {
          content: [{ type: 'text', text: `No linked memories found for ${id}` }],
        }
      }

      return {
        content: [{ type: 'text', text: formatMemoryList(items) }],
      }
    },
  )
}
