import { loadConfig, getDatabase, getRecentMemories } from '@recall/core'
import { writeFileSync } from 'fs'
import { join } from 'path'

export async function exportCmd(): Promise<void> {
  const config = loadConfig()
  const adapter = await getDatabase(config)

  try {
    // Fetch all memories — use a large limit; getRecentMemories handles deleted_at filter
    const memories = await getRecentMemories(adapter.db, { limit: 100_000 })

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const filename = `recall-export-${timestamp}.json`
    const outPath = join(process.cwd(), filename)

    const exportData = {
      exportedAt: new Date().toISOString(),
      version: '1',
      memories,
    }

    writeFileSync(outPath, JSON.stringify(exportData, null, 2), 'utf-8')
    console.log(`Exported ${memories.length} memories to ${filename}`)
  } finally {
    await adapter.close()
  }
}
