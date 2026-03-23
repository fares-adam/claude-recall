import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join, dirname, resolve } from 'path'
import { homedir } from 'os'
import { fileURLToPath } from 'url'

function getClaudeSettingsPath(): string {
  return join(homedir(), '.claude', 'settings.json')
}

function loadJsonFile<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback
  try {
    const raw = readFileSync(filePath, 'utf-8')
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function findIntegrationsDir(): string {
  const thisDir = dirname(fileURLToPath(import.meta.url))
  // packages/cli/src/commands -> packages/cli -> packages -> root
  const root = resolve(thisDir, '..', '..', '..', '..')
  const intDir = join(root, 'integrations', 'claude-code')
  if (existsSync(intDir)) return intDir
  throw new Error(`Cannot find integrations/claude-code directory (looked at ${intDir})`)
}

interface McpServerConfig {
  command: string
  args?: string[]
  env?: Record<string, string>
}

interface HookEntry {
  type: string
  command: string
  timeout?: number
}

interface HookMatcher {
  matcher?: string
  hooks: HookEntry[]
}

interface ClaudeSettings {
  mcpServers?: Record<string, McpServerConfig>
  hooks?: Record<string, HookMatcher[]>
  [key: string]: unknown
}

export async function integrate(): Promise<void> {
  const settingsPath = getClaudeSettingsPath()
  const settingsDir = dirname(settingsPath)

  if (!existsSync(settingsDir)) {
    mkdirSync(settingsDir, { recursive: true })
  }

  const settings = loadJsonFile<ClaudeSettings>(settingsPath, {})

  const integrationsDir = findIntegrationsDir()

  // Load MCP config from integrations
  const mcpConfig = loadJsonFile<{ mcpServers?: Record<string, McpServerConfig> }>(
    join(integrationsDir, 'mcp.json'),
    {},
  )

  // Load hooks config from integrations
  const hooksConfig = loadJsonFile<{ hooks?: Record<string, HookMatcher[]> }>(
    join(integrationsDir, 'hooks.json'),
    {},
  )

  // Merge MCP servers
  if (mcpConfig.mcpServers) {
    settings.mcpServers = {
      ...(settings.mcpServers ?? {}),
      ...mcpConfig.mcpServers,
    }
  }

  // Merge hooks — append new hooks, don't duplicate
  if (hooksConfig.hooks) {
    settings.hooks = settings.hooks ?? {}

    for (const [eventName, matchers] of Object.entries(hooksConfig.hooks)) {
      const existing = settings.hooks[eventName] ?? []

      for (const matcher of matchers) {
        // Check if this exact command is already present
        const alreadyPresent = existing.some((m) =>
          m.hooks.some((h) =>
            matcher.hooks.some((nh) => nh.command === h.command),
          ),
        )
        if (!alreadyPresent) {
          existing.push(matcher)
        }
      }

      settings.hooks[eventName] = existing
    }
  }

  writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf-8')
  console.log('Recall integrated into Claude Code settings.')
  console.log(`  MCP server: recall`)
  console.log(`  Hook: SessionStart -> recall hook session-start`)
}
