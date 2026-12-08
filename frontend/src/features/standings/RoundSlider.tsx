import { useId } from 'react'

import { cn } from '@/shared/lib/utils'

export type RoundSliderProps = {
  round: number
  maxRound: number
  raceName?: string
  disabled?: boolean
  onChange: (round: number) => void
  className?: string
}

export function RoundSlider({
  round,
  maxRound,
  raceName,
  disabled = false,
  onChange,
  className,
}: RoundSliderProps) {
  const inputId = useId()
  const safeMax = Math.max(maxRound, round, 1)

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          Round
        </label>
        <p className="font-mono text-xs text-muted-foreground">
          Round {round}
          {raceName ? ` · ${raceName}` : ''}
        </p>
      </div>
      <input
        id={inputId}
        type="range"
        min={1}
        max={safeMax}
        step={1}
        value={round}
        disabled={disabled || safeMax <= 1}
        aria-valuetext={raceName ? `Round ${round}, ${raceName}` : `Round ${round}`}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className="h-2 w-full cursor-pointer accent-red-600 disabled:cursor-not-allowed disabled:opacity-50"
      />
      <div className="flex justify-between font-mono text-[0.65rem] text-muted-foreground">
        <span>1</span>
        <span>{safeMax}</span>
      </div>
    </div>
  )
}
