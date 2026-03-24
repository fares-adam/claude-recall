import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { workerFetch, MEMORY_TYPE_VALUES } from '../types.js'

const CandidateSchema = z.object({
  type: z.enum(MEMORY_TYPE_VALUES),
  title: z.string(),
  narrative: z.string(),
  domain: z.array(z.string()).optional(),
  subtitle: z.string().optional(),
  facts: z.array(z.string()).optional(),
  project: z.string().optional(),
  repo: z.string().optional(),
  files: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  git_branch: z.string().optional(),
})

const EditsSchema = z.object({
  title: z.string().optional(),
  narrative: z.string().optional(),
  subtitle: z.string().optional(),
  facts: z.array(z.string()).optional(),
  domain: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  confidence: z.number().int().min(0).max(3).optional(),
}).optional()

export function registerReviewTools(server: McpServer, workerUrl: string): void {
  // recall_add_pending
  server.tool(
    'recall_add_pending',
    'Stage memory candidates for human review at wrap time. Call with proposed memories from the session.',
    {
      candidates: z
        .array(CandidateSchema)
        .min(1)
        .describe('Array of memory candidates to stage for review'),
    },
    async ({ candidates }) => {
      const result = await workerFetch(`${workerUrl}/api/review/pending`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidates }),
      })

      if (!result.ok) {
        return { content: [{ type: 'text', text: `Error: ${result.error}` }] }
      }

      const body = result.data as { count: number; items: Array<{ id: string; title: string }> }
      const idList = body.items.map((item, i) => `[${i + 1}] ${item.id} — ${item.title}`).join('\n')
      return {
        content: [{ type: 'text', text: `Staged ${body.count} candidate${body.count !== 1 ? 's' : ''} for review.\n${idList}` }],
      }
    },
  )

  // recall_approve
  server.tool(
    'recall_approve',
    'Approve a pending memory candidate. Use during wrap review when user approves an item.',
    {
      id: z.string().describe('Pending review item ID to approve'),
      edits: EditsSchema.describe('Optional edits to apply before saving'),
    },
    async ({ id, edits }) => {
      const body: Record<string, unknown> = { status: 'approved' }
      if (edits) body['edits'] = edits

      const result = await workerFetch(
        `${workerUrl}/api/review/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      )

      if (!result.ok) {
        return { content: [{ type: 'text', text: `Error: ${result.error}` }] }
      }

      const updated = result.data as { id: string; title: string }
      return {
        content: [
          {
            type: 'text',
            text: `✅ Memory saved: #${updated.id} — ${updated.title}`,
          },
        ],
      }
    },
  )

  // recall_decline
  server.tool(
    'recall_decline',
    'Decline a pending memory candidate. Use during wrap review when user declines an item.',
    {
      id: z.string().describe('Pending review item ID to decline'),
    },
    async ({ id }) => {
      const result = await workerFetch(
        `${workerUrl}/api/review/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'declined' }),
        },
      )

      if (!result.ok) {
        return { content: [{ type: 'text', text: `Error: ${result.error}` }] }
      }

      return {
        content: [{ type: 'text', text: `❌ Declined: #${id}` }],
      }
    },
  )
}
