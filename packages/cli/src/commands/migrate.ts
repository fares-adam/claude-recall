import { loadConfig, getDatabase, initDatabase } from '@recall/core'
import { join } from 'path'

export async function migrate(): Promise<void> {
  const config = loadConfig()
  const adapter = await getDatabase(config)

  try {
    await initDatabase(adapter, config)
    const dbPath =
      config.dbAdapter === 'sqlite'
        ? join(config.dataDir, 'data', 'recall.db')
        : (config.databaseUrl ?? 'postgres')
    console.log(`Database initialized at ${dbPath}`)
  } finally {
    await adapter.close()
  }
}
