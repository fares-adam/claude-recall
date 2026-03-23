import { loadConfig } from '@recall/core'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

function getPidFilePath(dataDir: string): string {
  return join(dataDir, 'worker.pid')
}

function readPidFile(pidFile: string): { pid: number; port: number } | null {
  if (!existsSync(pidFile)) return null
  try {
    const raw = readFileSync(pidFile, 'utf-8')
    return JSON.parse(raw) as { pid: number; port: number }
  } catch {
    return null
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export async function status(): Promise<void> {
  const config = loadConfig()
  const pidFile = getPidFilePath(config.dataDir)

  const info = readPidFile(pidFile)
  if (!info || !isProcessAlive(info.pid)) {
    console.log('Recall worker is not running.')
    return
  }

  console.log(`Recall worker is running (PID ${info.pid}) on http://localhost:${info.port}`)

  try {
    const res = await fetch(`http://localhost:${info.port}/api/health`)
    if (res.ok) {
      const body = await res.json() as Record<string, unknown>
      console.log('Health:', JSON.stringify(body, null, 2))
    } else {
      console.log(`Health check returned HTTP ${res.status}`)
    }
  } catch {
    console.log('Worker process is alive but health endpoint is not responding.')
  }
}
