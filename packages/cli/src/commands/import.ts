import { loadConfig, getDatabase, insertMemory } from '@recall/core'
import type { NewMemory } from '@recall/core'
import { readFileSync, existsSync } from 'fs'

interface RecallExportFormat {
  version: string
  exportedAt: string
  memories: NewMemory[]
}

interface ClaudeMemFormat {
  memories: Array<{
    id?: string
    title?: string
    content?: string
    text?: string
    narrative?: string
    type?: string
    tags?: string[]
    created_at?: string | number
    [key: string]: unknown
  }>
}

function parseFile(filePath: string): NewMemory[] {
  const raw = readFileSync(filePath, 'utf-8')
  const data = JSON.parse(raw) as RecallExportFormat | ClaudeMemFormat | NewMemory[]

  // Our own export format: { version, exportedAt, memories: [...] }
  if (typeof data === 'object' && !Array.isArray(data) && 'memories' in data) {
    const obj = data as RecallExportFormat | ClaudeMemFormat

    // Detect our format vs claude-mem format by checking first memory shape
    const firstMemory = Array.isArray(obj.memories) ? obj.memories[0] : undefined
    if (firstMemory && 'narrative' in firstMemory && 'type' in firstMemory) {
      // Our format
      return (obj as RecallExportFormat).memories.map((m) => ({
        ...m,
        created_at: m.created_at ? new Date(m.created_at as unknown as string | number) : undefined,
        updated_at: m.updated_at ? new Date(m.updated_at as unknown as string | number) : undefined,
      }))
    }

    // claude-mem format: { memories: [{ title, content/text, ... }] }
    return (obj as ClaudeMemFormat).memories.map((m) => ({
      id: typeof m.id === 'string' ? m.id : undefined,
      type: 'discovery' as const,
      title: m.title ?? 'Imported memory',
      narrative: (m.narrative ?? m.content ?? m.text ?? '') as string,
      facts: [] as string[],
      tags: Array.isArray(m.tags) ? (m.tags as string[]) : [],
      domain: [] as string[],
      files: [] as string[],
      linked_memories: [] as string[],
      created_at: m.created_at ? new Date(m.created_at as string | number) : undefined,
    }))
  }

  // Plain array of NewMemory
  if (Array.isArray(data)) {
    return (data as NewMemory[]).map((m) => ({
      ...m,
      created_at: m.created_at ? new Date(m.created_at as unknown as string | number) : undefined,
      updated_at: m.updated_at ? new Date(m.updated_at as unknown as string | number) : undefined,
    }))
  }

  throw new Error('Unrecognised import file format.')
}

export async function importCmd(args: string[]): Promise<void> {
  const filePath = args[0]
  if (!filePath) {
    console.error('Usage: recall import <file.json>')
    process.exit(1)
  }

  if (!existsSync(filePath)) {
    console.error(`File not found: ${filePath}`)
    process.exit(1)
  }

  const memories = parseFile(filePath)
  const config = loadConfig()
  const adapter = await getDatabase(config)

  let count = 0
  try {
    for (const mem of memories) {
      await insertMemory(adapter.db, mem)
      count++
    }
    console.log(`Imported ${count} memories`)
  } finally {
    await adapter.close()
  }
}
