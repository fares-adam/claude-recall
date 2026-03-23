import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { loadConfig } from '@recall/core'
import { registerAllTools } from './tools/index.js'

const config = loadConfig()
const server = new McpServer({
  name: 'recall',
  version: '0.1.0',
})

const workerUrl = `http://${config.workerHost ?? 'localhost'}:${config.workerPort}`
registerAllTools(server, workerUrl)

const transport = new StdioServerTransport()
await server.connect(transport)
