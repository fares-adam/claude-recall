import { createApp } from './app.ts'
import { loadConfig } from '@recall/core'

const config = loadConfig()
const { app, adapter } = await createApp()

const server = Bun.serve({
  port: config.workerPort,
  fetch: app.fetch,
})

console.log(`Recall worker running on http://localhost:${server.port}`)

// Graceful shutdown
process.on('SIGTERM', async () => {
  await adapter.close()
  process.exit(0)
})
