import { getCompound } from '@/shared/f1/compounds'
import { cn } from '@/shared/lib/utils'

type TyreBadgeProps = {
  compound: string | null | undefined
  age?: number | null
  showName?: boolean
  className?: string
}

export function TyreBadge({ compound, age, showName = false, className }: TyreBadgeProps) {
  const theme = getCompound(compound)

  if (!theme) {
    return <span className="text-muted-foreground">—</span>
  }

  const ageLabel = age === null || age === undefined ? null : `${age} ${age === 1 ? 'lap' : 'laps'}`
  const label = [theme.name, ageLabel].filter(Boolean).join(', ')

  return (
    <span className={cn('inline-flex items-center gap-1.5', className)} aria-label={label}>
      <span
        data-testid="tyre-badge"
        data-compound={theme.id}
        aria-hidden
        className={cn(
          'inline-grid size-6 shrink-0 place-items-center rounded-full text-[0.625rem] font-bold ring-1',
          theme.bg,
          theme.text,
          theme.ring,
        )}
      >
        {theme.letter}
      </span>
      {showName ? <span className="text-xs font-medium">{theme.name}</span> : null}
      {ageLabel ? (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">{ageLabel}</span>
      ) : null}
    </span>
  )
}
