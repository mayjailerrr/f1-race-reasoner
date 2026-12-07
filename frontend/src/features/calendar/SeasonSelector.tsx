import { cn } from '@/shared/lib/utils'

const selectClassName =
  'h-9 min-w-28 rounded-lg border border-input bg-transparent px-3 py-1 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 dark:bg-input/30 dark:disabled:bg-input/80'

type SeasonSelectorProps = {
  seasons: number[]
  value: number | null
  onChange: (year: number) => void
  disabled?: boolean
}

export function SeasonSelector({ seasons, value, onChange, disabled }: SeasonSelectorProps) {
  const options = [...seasons]

  if (value !== null && !options.includes(value)) {
    options.push(value)
  }

  options.sort((a, b) => b - a)

  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <span className="text-muted-foreground">Season</span>
      <select
        aria-label="Season"
        className={cn(selectClassName)}
        value={value ?? ''}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={disabled || options.length === 0}
      >
        {value === null ? (
          <option value="" disabled>
            Select season
          </option>
        ) : null}
        {options.map((season) => (
          <option key={season} value={season}>
            {season}
          </option>
        ))}
      </select>
    </label>
  )
}
