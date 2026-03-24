interface ConfidenceDotsProps {
  confidence: number
  size?: 'sm' | 'md'
  onChange?: (value: 1 | 2 | 3) => void
}

const LABELS: Record<number, string> = { 1: 'Low', 2: 'Med', 3: 'High' }

export default function ConfidenceDots({ confidence, size = 'md', onChange }: ConfidenceDotsProps) {
  const dotSize = size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5'
  const safeConf = Math.max(1, Math.min(3, confidence ?? 2)) as 1 | 2 | 3

  return (
    <span
      className={`inline-flex items-center gap-1 ${onChange ? 'cursor-pointer' : ''}`}
      title={onChange ? 'Click to change confidence' : `Confidence: ${LABELS[safeConf]}`}
    >
      {([1, 2, 3] as const).map((level) => (
        <span
          key={level}
          onClick={onChange ? (e) => { e.stopPropagation(); onChange(level) } : undefined}
          className={`${dotSize} rounded-full transition-opacity ${
            level <= safeConf ? 'bg-primary' : 'bg-outline-variant'
          } ${onChange ? 'hover:opacity-70' : ''}`}
        />
      ))}
      <span className="text-[10px] text-on-surface-variant ml-0.5 font-mono">
        {LABELS[safeConf]}
      </span>
    </span>
  )
}
