import { useMemo } from 'react'

import { cn } from '@/shared/lib/utils'
import { WeatherBadge } from './WeatherBadge'
import { groupWeatherRuns, type WeatherCondition, type WeatherTimelineEntry } from './weather'

const RUN_CLASSES: Record<WeatherCondition, string> = {
  dry: 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20',
  intermediate: 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20',
  wet: 'border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20',
}

type WeatherTimelineProps = {
  entries: ReadonlyArray<WeatherTimelineEntry>
  totalLaps?: number
  activeLap?: number | null
  onSelectLap?: (lap: number) => void
  label?: string
  className?: string
}

export function WeatherTimeline({
  entries,
  totalLaps,
  activeLap = null,
  onSelectLap,
  label = 'Weather timeline',
  className,
}: WeatherTimelineProps) {
  const runs = useMemo(() => groupWeatherRuns(entries, totalLaps), [entries, totalLaps])

  if (runs.length === 0) {
    return null
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <ol className="flex items-stretch gap-1.5" aria-label={label}>
        {runs.map((run) => {
          const isActive =
            activeLap !== null && activeLap >= run.startLap && activeLap <= run.endLap
          const content = (
            <>
              <span
                className={cn(
                  'flex h-full min-h-14 flex-col justify-center gap-1 rounded-lg border px-2 py-2 transition-colors',
                  RUN_CLASSES[run.condition],
                  isActive && 'ring-2 ring-foreground/40',
                )}
              >
                <WeatherBadge
                  condition={run.condition}
                  size="sm"
                  showLabel={run.laps > 1}
                  className="self-start"
                />
                <span className="font-mono text-[0.6875rem] font-semibold tabular-nums text-foreground/80">
                  L{run.startLap}
                </span>
              </span>
              <span className="mt-1 block text-center font-mono text-[0.6875rem] tabular-nums text-muted-foreground">
                Laps {run.startLap}–{run.endLap}
              </span>
            </>
          )

          return (
            <li
              key={`${run.startLap}-${run.condition}-${run.endLap}`}
              className="min-w-0"
              style={{ flexGrow: run.laps }}
            >
              {onSelectLap ? (
                <button
                  type="button"
                  onClick={() => onSelectLap(run.startLap)}
                  aria-pressed={isActive}
                  className="block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {content}
                </button>
              ) : (
                <div>{content}</div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
