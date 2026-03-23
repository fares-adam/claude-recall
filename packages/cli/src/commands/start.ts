import { loadConfig } from '@recall/core'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join, resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { homedir } from 'os'

function getPidFilePath(dataDir: string): string {
  return join(dataDir, 'worker.pid')
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function readPidFile(pidFile: string): { pid: number; port: number } | null {
  if (!existsSync(pidFile)) return null
  try {
    const raw = readFileSync(pidFile, 'utf-8')
    const parsed = JSON.parse(raw) as { pid: number; port: number }
    return parsed
  } catch {
    return null
  }
}

async function waitForHealth(port: number, timeoutMs = 3000): Promise<boolean> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://localhost:${port}/api/health`)
      if (res.ok) return true
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}

function findWorkerPath(): string {
  // Try resolving relative to this file's location (monorepo structure)
  const thisDir = dirname(fileURLToPath(import.meta.url))
  // packages/cli/src/commands -> packages/cli -> packages -> root
  const root = resolve(thisDir, '..', '..', '..', '..')
  const workerIndex = join(root, 'packages', 'worker', 'src', 'index.ts')
  if (existsSync(workerIndex)) return workerIndex

  // Try node_modules resolution
  try {
    const resolved = import.meta.resolve?.('@recall/worker/src/index.ts')
    if (resolved) {
      const path = fileURLToPath(resolved)
      if (existsSync(path)) return path
    }
  } catch {
    // ignore
  }

  throw new Error('Cannot find @recall/worker. Make sure packages/worker exists.')
}

export async function start(): Promise<void> {
  const config = loadConfig()
  const { dataDir, workerPort } = config

  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true })
  }

  const pidFile = getPidFilePath(dataDir)
  const existing = readPidFile(pidFile)
  if (existing && isProcessAlive(existing.pid)) {
    console.log(`Recall worker is already running (PID ${existing.pid}) on http://localhost:${existing.port}`)
    return
  }

  const workerPath = findWorkerPath()

  const proc = Bun.spawn(['bun', 'run', workerPath], {
    detached: true,
    stdio: ['ignore', 'ignore', 'ignore'],
    env: { ...process.env },
  })

  const pid = proc.pid
  writeFileSync(pidFile, JSON.stringify({ pid, port: workerPort }), 'utf-8')

  // Detach so it keeps running after this process exits
  proc.unref()

  console.log(`Recall worker started (PID ${pid}) on http://localhost:${workerPort}`)

  const healthy = await waitForHealth(workerPort)
  if (healthy) {
    console.log('Worker is healthy and ready.')
  } else {
    console.log('Worker started but did not respond to health check within 3s. It may still be starting.')
  }
}
