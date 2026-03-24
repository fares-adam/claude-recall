import type { MemoryType } from '@/lib/types'

const TYPE_CONFIG: Record<
  MemoryType,
  { label: string; bg: string; text: string; dot: string }
> = {
  decision: {
    label: 'Decision',
    bg: 'bg-primary/15',
    text: 'text-primary',
    dot: 'bg-primary',
  },
  discovery: {
    label: 'Discovery',
    bg: 'bg-blue-400/15',
    text: 'text-blue-400',
    dot: 'bg-blue-400',
  },
  bugfix: {
    label: 'Bugfix',
    bg: 'bg-rose-400/15',
    text: 'text-rose-400',
    dot: 'bg-rose-400',
  },
  feature: {
    label: 'Feature',
    bg: 'bg-violet-400/15',
    text: 'text-violet-400',
    dot: 'bg-violet-400',
  },
  change: {
    label: 'Change',
    bg: 'bg-emerald-400/15',
    text: 'text-emerald-400',
    dot: 'bg-emerald-400',
  },
  refactor: {
    label: 'Refactor',
    bg: 'bg-amber-400/15',
    text: 'text-amber-400',
    dot: 'bg-amber-400',
  },
}

export function typeColor(type: MemoryType): string {
  const map: Record<MemoryType, string> = {
    decision: '#c0c1ff',
    discovery: '#60a5fa',
    bugfix: '#fb7185',
    feature: '#a78bfa',
    change: '#34d399',
    refactor: '#fbbf24',
  }
  return map[type] ?? '#928f9e'
}

interface TypeChipProps {
  type: MemoryType
  size?: 'sm' | 'md'
}

export default function TypeChip({ type, size = 'md' }: TypeChipProps) {
  const config = TYPE_CONFIG[type] ?? {
    label: type,
    bg: 'bg-outline/15',
    text: 'text-on-surface-variant',
    dot: 'bg-outline',
  }

  const sizeClasses = size === 'sm' ? 'text-[10px] px-1.5 py-0.5 gap-1' : 'text-xs px-2 py-1 gap-1.5'

  return (
    <span
      className={`inline-flex items-center rounded-full font-medium tracking-wide uppercase ${config.bg} ${config.text} ${sizeClasses}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${config.dot}`} />
      {config.label}
    </span>
  )
}
