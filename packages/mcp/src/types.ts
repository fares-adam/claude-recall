import type { Memory } from '@recall/core'

export type { Memory }

// Re-export MemoryType for use across tools
export const MEMORY_TYPE_VALUES = [
  'decision',
  'discovery',
  'bugfix',
  'feature',
  'change',
  'refactor',
] as const

export type MemoryType = (typeof MEMORY_TYPE_VALUES)[number]

const TYPE_EMOJI: Record<MemoryType, string> = {
  decision: '⚖️',
  discovery: '🔵',
  bugfix: '🔴',
  feature: '🟣',
  change: '✅',
  refactor: '🔄',
}

const CONFIDENCE_DOTS = ['', '●○○', '●●○', '●●●'] as const

export function formatMemory(m: Memory): string {
  const emoji = TYPE_EMOJI[m.type as MemoryType] ?? '📝'
  const confidence = CONFIDENCE_DOTS[m.confidence ?? 2] ?? ''
  const domains = Array.isArray(m.domain) ? m.domain.join(', ') : ''
  const tags = Array.isArray(m.tags) && m.tags.length > 0 ? `[${m.tags.join(', ')}]` : ''

  const ageInDays = Math.floor((Date.now() - new Date(m.created_at).getTime()) / 86_400_000)
  const staleWarning = ageInDays > 180 ? ' ⚠️ LIKELY STALE' : ageInDays > 60 ? ' (~may be stale)' : ''

  const lines: string[] = [
    `${emoji} **${m.title}** ${confidence}`,
    m.subtitle ? `*${m.subtitle}*` : '',
    `> ${m.narrative}`,
    Array.isArray(m.facts) && m.facts.length > 0 ? m.facts.map((f: string) => `- ${f}`).join('\n') : '',
    `📁 ${m.repo ?? 'unknown'} · ${m.git_branch ?? 'unknown'} ${domains} ${tags}`,
    `📅 ${ageInDays}d ago${staleWarning}`,
  ]

  return lines.filter(Boolean).join('\n')
}

export async function workerFetch(
  url: string,
  options?: RequestInit,
): Promise<{ ok: boolean; status: number; data: unknown; error?: string }> {
  try {
    const res = await fetch(url, options)
    const contentType = res.headers.get('content-type') ?? ''
    let data: unknown = null

    if (contentType.includes('application/json')) {
      data = await res.json()
    } else {
      data = await res.text()
    }

    if (!res.ok) {
      const errMsg =
        typeof data === 'object' && data !== null && 'error' in data
          ? String((data as Record<string, unknown>)['error'])
          : `HTTP ${res.status}`
      return { ok: false, status: res.status, data, error: errMsg }
    }

    return { ok: true, status: res.status, data }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      status: 0,
      data: null,
      error: `Worker unreachable: ${message}. Make sure the Recall worker is running.`,
    }
  }
}
