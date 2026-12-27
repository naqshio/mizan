/**
 * Obsidian/gold shimmer placeholders shown instantly while a console page streams in.
 * The shimmer animates `transform` only and is disabled by the global reduced-motion rule.
 */
export function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-lg bg-ink ${className}`}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-gold/10 to-transparent" />
    </div>
  );
}

export function ConsoleSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col gap-8">
      <span className="sr-only">{label}</span>
      <div className="flex flex-col gap-3">
        <SkeletonBlock className="h-9 w-64" />
        <SkeletonBlock className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonBlock key={i} className="h-11 w-24 rounded-full" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <SkeletonBlock key={i} className="h-28 border border-line" />
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <SkeletonBlock key={i} className="h-20 border border-line" />
        ))}
      </div>
    </div>
  );
}
