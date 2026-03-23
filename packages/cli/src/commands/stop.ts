import { loadConfig } from '@recall/core'
import { existsSync, readFileSync, unlinkSync } from 'fs'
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

export async function stop(): Promise<void> {
  const config = loadConfig()
  const pidFile = getPidFilePath(config.dataDir)

  const info = readPidFile(pidFile)
  if (!info) {
    console.log('Recall worker is not running (no PID file found).')
    return
  }

  try {
    process.kill(info.pid, 'SIGTERM')
    console.log(`Recall worker stopped (PID ${info.pid}).`)
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ESRCH') {
      console.log(`Process ${info.pid} was not running (already stopped).`)
    } else {
      console.error(`Failed to stop worker: ${String(err)}`)
    }
  } finally {
    if (existsSync(pidFile)) {
      unlinkSync(pidFile)
    }
  }
}
