import type { Memory } from '@/lib/types'
import TypeChip, { typeColor } from './TypeChip'
import ConfidenceDots from './ConfidenceDots'
import { formatRelativeTime } from '@/lib/utils'

interface MemoryCardProps {
  memory: Memory
  compact?: boolean
  showTimeline?: boolean
}

export default function MemoryCard({ memory, compact = false, showTimeline = false }: MemoryCardProps) {
  return (
    <div className={`relative ${showTimeline ? 'pl-8' : ''}`}>
      {showTimeline && (
        <span
          className="absolute left-0 top-4 w-3 h-3 rounded-full border-2 border-surface-container-low z-10"
          style={{ backgroundColor: typeColor(memory.type), transform: 'translateX(-50%)' }}
        />
      )}

      <div
        className={`bg-surface-container rounded-xl border border-outline-variant/20 hover:border-outline-variant/40 transition-colors ${
          compact ? 'p-3' : 'p-4'
        }`}
      >
        {/* Header row */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <TypeChip type={memory.type} size={compact ? 'sm' : 'md'} />
            {memory.domain && memory.domain.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary-container/60 text-secondary font-medium uppercase tracking-wide">
                {memory.domain[0]}
              </span>
            )}
            {memory.repo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-tertiary-container/40 text-tertiary font-mono">
                {memory.repo}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <ConfidenceDots confidence={memory.confidence} size="sm" />
          </div>
        </div>

        {/* Title */}
        <h3 className={`font-semibold text-on-surface tracking-tight mb-1 text-sm`}>
          {memory.title}
        </h3>

        {/* Body */}
        {!compact && (
          <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-2 mb-3">
            {memory.narrative}
          </p>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 mt-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {memory.tags?.slice(0, compact ? 2 : 4).map((tag) => (
              <span
                key={tag}
                className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-mono"
              >
                #{tag}
              </span>
            ))}
            {memory.tags && memory.tags.length > (compact ? 2 : 4) && (
              <span className="text-[10px] text-outline">
                +{memory.tags.length - (compact ? 2 : 4)}
              </span>
            )}
          </div>
          <span className="text-[10px] text-outline flex-shrink-0 font-mono">
            {formatRelativeTime(memory.created_at)}
          </span>
        </div>
      </div>
    </div>
  )
}
