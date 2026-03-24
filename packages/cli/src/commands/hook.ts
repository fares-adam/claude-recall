import { loadConfig } from '@recall/core'

async function runCommand(cmd: string, args: string[]): Promise<string> {
  const proc = Bun.spawn([cmd, ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const output = await new Response(proc.stdout).text()
  return output.trim()
}

async function getGitRemote(): Promise<string> {
  try {
    const url = await runCommand('git', ['remote', 'get-url', 'origin'])
    // Parse repo name from URL:
    // https://github.com/org/repo.git -> repo
    // git@github.com:org/repo.git -> repo
    const match = url.match(/\/([^/]+?)(?:\.git)?$/)
    return match?.[1] ?? ''
  } catch {
    return ''
  }
}

async function getGitBranch(): Promise<string> {
  try {
    return await runCommand('git', ['branch', '--show-current'])
  } catch {
    return ''
  }
}

function formatMemories(memories: unknown[]): string {
  if (!memories.length) return ''

  const lines: string[] = ['## Recent Memories\n']
  for (const m of memories) {
    const mem = m as Record<string, unknown>
    const date = mem['created_at']
      ? new Date(mem['created_at'] as string | number).toLocaleDateString()
      : ''
    lines.push(`**[${String(mem['type'] ?? 'memory')}] ${String(mem['title'] ?? '')}**${date ? ` — ${date}` : ''}`)
    if (mem['narrative']) {
      lines.push(String(mem['narrative']))
    }
    lines.push('')
  }
  return lines.join('\n')
}

export async function hookCmd(args: string[]): Promise<void> {
  if (args[0] !== 'session-start') {
    // Unknown hook subcommand — do nothing, output empty
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: '' } }) + '\n')
    return
  }

  const config = loadConfig()
  const repo = await getGitRemote()
  const branch = await getGitBranch()
  const project = process.cwd().split('/').pop() ?? ''

  let memoriesText = ''
  try {
    const url = new URL(`http://localhost:${config.workerPort}/api/memories`)
    if (repo) url.searchParams.set('repo', repo)
    if (branch) url.searchParams.set('branch', branch)
    url.searchParams.set('limit', '8')
    url.searchParams.set('sort', 'created_at')
    url.searchParams.set('order', 'desc')

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(3000) })
    if (res.ok) {
      const data = await res.json() as { items?: unknown[] } | unknown[]
      const list: unknown[] = Array.isArray(data)
        ? data
        : (data as { items?: unknown[] }).items ?? []
      memoriesText = formatMemories(list)
    }
  } catch {
    // Worker not running or timeout — silent, don't block the session
  }

  const onboardingPrompt = `
IMPORTANT: Before doing anything else in this session — including invoking any skill or tool — you MUST output the following questions to the user verbatim as your very first response:

---
Before we begin, a few quick questions to anchor memory retrieval:
1. Repo: ${repo || '(unknown)'}  — correct? (y/n or type correction)
2. Branch: ${branch || '(unknown)'}  — correct? (y/n or type correction)
3. Goal for this session? (1 sentence)
4. Domain focus? (backend / frontend / api / db / ui-ux / infra / other / skip)

After the user responds:
- If they corrected the repo or branch, call \`recall_context\` with the corrected values to reload memories scoped to the right repo/branch.
- Briefly acknowledge the goal and domain (one line), then proceed with the session.
- Do not call \`recall_context\` if the repo and branch were confirmed correct — recent memories are already injected above.
`

  const output = {
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: (memoriesText ? memoriesText + '\n' : '') + onboardingPrompt,
    },
  }

  process.stdout.write(JSON.stringify(output) + '\n')
}
