import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { registerSearchTools } from './search.js'
import { registerContextTools } from './context.js'
import { registerReviewTools } from './review.js'

export function registerAllTools(server: McpServer, workerUrl: string): void {
  registerSearchTools(server, workerUrl)
  registerContextTools(server, workerUrl)
  registerReviewTools(server, workerUrl)
}
