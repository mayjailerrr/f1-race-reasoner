import { cn } from '@/shared/lib/utils'
import { compoundLabel } from './format'
import type { Compound } from './hooks'

const COMPOUND_CLASSES: Record<Compound, string> = {
  soft: 'bg-red-600/15 text-red-700 ring-red-600/25 dark:text-red-400',
  medium: 'bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-400',
  hard: 'bg-zinc-500/15 text-zinc-700 ring-zinc-500/25 dark:text-zinc-300',
}

export function CompoundChips({
  strategy,
  className,
}: {
  strategy: Compound[]
  className?: string
}) {
  return (
    <span className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {strategy.map((compound, index) => (
        <span key={`${compound}-${index}`} className="inline-flex items-center gap-1.5">
          {index > 0 ? (
            <span aria-hidden className="text-xs text-muted-foreground">
              →
            </span>
          ) : null}
          <span
            className={cn(
              'inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1',
              COMPOUND_CLASSES[compound],
            )}
          >
            {compoundLabel(compound)}
          </span>
        </span>
      ))}
    </span>
  )
}
