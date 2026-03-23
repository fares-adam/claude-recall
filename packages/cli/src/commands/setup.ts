import { loadConfig, saveConfig } from '@recall/core'
import { migrate } from './migrate.ts'

function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question)
    let answer = ''
    process.stdin.setEncoding('utf-8')
    process.stdin.resume()
    process.stdin.once('data', (chunk) => {
      answer = String(chunk).trim()
      process.stdin.pause()
      resolve(answer)
    })
  })
}

export async function setup(): Promise<void> {
  console.log('Recall Setup Wizard\n')

  const currentConfig = loadConfig()

  // 1. DB adapter
  const adapterRaw = await prompt(`Database adapter (sqlite/postgres) [${currentConfig.dbAdapter}]: `)
  const dbAdapter = adapterRaw === 'postgres' ? 'postgres' : 'sqlite'

  let databaseUrl: string | undefined
  if (dbAdapter === 'postgres') {
    const urlRaw = await prompt('DATABASE_URL: ')
    databaseUrl = urlRaw || undefined
    if (!databaseUrl) {
      console.error('DATABASE_URL is required for postgres adapter.')
      process.exit(1)
    }
  }

  // 2. Worker port
  const portRaw = await prompt(`Worker port [${currentConfig.workerPort}]: `)
  const workerPort = portRaw ? parseInt(portRaw, 10) : currentConfig.workerPort
  if (isNaN(workerPort)) {
    console.error('Invalid port number.')
    process.exit(1)
  }

  // 3. Dashboard port
  const dashPortRaw = await prompt(`Dashboard port [${currentConfig.dashboardPort}]: `)
  const dashboardPort = dashPortRaw ? parseInt(dashPortRaw, 10) : currentConfig.dashboardPort
  if (isNaN(dashboardPort)) {
    console.error('Invalid dashboard port number.')
    process.exit(1)
  }

  // 4. Save config
  saveConfig({ dbAdapter, databaseUrl, workerPort, dashboardPort })
  console.log('\nConfiguration saved.')

  // 5. Run migrate
  console.log('Initializing database...')
  await migrate()

  console.log("\nSetup complete. Run 'recall start' to begin.")
}
