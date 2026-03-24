interface EmptyStateProps {
  icon?: string
  title: string
  description?: string
}

export default function EmptyState({ icon = '◎', title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-8 text-center">
      <div className="text-5xl mb-4 text-outline opacity-40 select-none font-mono">{icon}</div>
      <p className="text-on-surface-variant font-medium text-sm">{title}</p>
      {description && (
        <p className="text-outline text-xs mt-1 max-w-xs leading-relaxed">{description}</p>
      )}
    </div>
  )
}
