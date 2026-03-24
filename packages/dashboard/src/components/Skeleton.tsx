interface SkeletonProps {
  className?: string
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      className={`animate-pulse bg-surface-container-high rounded ${className}`}
    />
  )
}

export function MemoryCardSkeleton() {
  return (
    <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/20">
      <div className="flex items-center gap-2 mb-3">
        <Skeleton className="w-20 h-5 rounded-full" />
        <Skeleton className="w-16 h-5 rounded-full" />
        <div className="ml-auto flex gap-1">
          <Skeleton className="w-2.5 h-2.5 rounded-full" />
          <Skeleton className="w-2.5 h-2.5 rounded-full" />
          <Skeleton className="w-2.5 h-2.5 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-4 w-3/4 mb-2" />
      <Skeleton className="h-3 w-full mb-1" />
      <Skeleton className="h-3 w-5/6 mb-3" />
      <div className="flex gap-2">
        <Skeleton className="h-4 w-12 rounded-full" />
        <Skeleton className="h-4 w-16 rounded-full" />
        <div className="ml-auto">
          <Skeleton className="h-3 w-14" />
        </div>
      </div>
    </div>
  )
}

export function StatCardSkeleton() {
  return (
    <div className="bg-surface-container rounded-xl p-5 border border-outline-variant/20">
      <Skeleton className="h-3 w-24 mb-3" />
      <Skeleton className="h-8 w-16 mb-1" />
      <Skeleton className="h-3 w-20" />
    </div>
  )
}
