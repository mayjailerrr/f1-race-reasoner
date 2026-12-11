import { TyreBadge } from '@/shared/components/f1'
import type { ResponseCompoundId } from '@/shared/f1/compounds'
import { cn } from '@/shared/lib/utils'

export function CompoundChips({
  strategy,
  className,
}: {
  strategy: ReadonlyArray<ResponseCompoundId>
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
          <TyreBadge compound={compound} showName />
        </span>
      ))}
    </span>
  )
}
