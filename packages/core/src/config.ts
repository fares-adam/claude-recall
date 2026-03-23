import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

export interface RecallConfig {
  dataDir: string
  dbAdapter: 'sqlite' | 'postgres'
  databaseUrl?: string
  workerHost?: string
  workerPort: number
  dashboardPort: number
}

const DEFAULTS: RecallConfig = {
  dataDir: join(homedir(), '.recall'),
  dbAdapter: 'sqlite',
  workerPort: 37800,
  dashboardPort: 3001,
}

function getConfigPath(dataDir: string): string {
  return join(dataDir, 'config.json')
}

function readConfigFile(dataDir: string): Partial<RecallConfig> {
  const configPath = getConfigPath(dataDir)
  if (!existsSync(configPath)) return {}
  try {
    const raw = readFileSync(configPath, 'utf-8')
    return JSON.parse(raw) as Partial<RecallConfig>
  } catch (err) {
    console.error(`[recall] Warning: failed to parse config file at ${configPath}:`, err)
    return {}
  }
}

export function loadConfig(): RecallConfig {
  // Start with defaults
  const config: RecallConfig = { ...DEFAULTS }

  // Apply env: RECALL_DATA_DIR first so we can read the right config file
  if (process.env['RECALL_DATA_DIR']) {
    config.dataDir = process.env['RECALL_DATA_DIR']
  }

  // Read config file from resolved dataDir
  const fileConfig = readConfigFile(config.dataDir)
  Object.assign(config, fileConfig)

  // Env vars override file config
  if (process.env['RECALL_DATA_DIR']) {
    config.dataDir = process.env['RECALL_DATA_DIR']
  }

  if (process.env['DATABASE_URL']) {
    config.dbAdapter = 'postgres'
    config.databaseUrl = process.env['DATABASE_URL']
  }

  if (process.env['RECALL_DB_ADAPTER']) {
    const adapter = process.env['RECALL_DB_ADAPTER']
    if (adapter === 'sqlite' || adapter === 'postgres') {
      config.dbAdapter = adapter
    }
  }

  if (process.env['RECALL_PORT']) {
    const port = parseInt(process.env['RECALL_PORT'], 10)
    if (!isNaN(port)) config.workerPort = port
  }

  return config
}

export function saveConfig(partial: Partial<RecallConfig>): void {
  const config = loadConfig()
  const updated = { ...config, ...partial }

  const configDir = updated.dataDir
  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true })
  }

  const configPath = getConfigPath(configDir)
  writeFileSync(configPath, JSON.stringify(updated, null, 2), 'utf-8')
}
