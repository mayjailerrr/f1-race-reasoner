import { Pause, Play } from 'lucide-react'

import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/lib/utils'
import { useReplayControl, useSetReplayControl } from './hooks'

const SPEED_OPTIONS = [1, 10, 100, 1000]
const DEFAULT_SPEED = 10

export function ReplayControls() {
  const controlQuery = useReplayControl()
  const setControl = useSetReplayControl()

  const state = controlQuery.data?.state ?? 'playing'
  const speed = controlQuery.data?.speed ?? DEFAULT_SPEED
  const isPaused = state === 'paused'
  const speedOptions = [...SPEED_OPTIONS]

  if (!speedOptions.includes(speed)) {
    speedOptions.push(speed)
  }

  speedOptions.sort((left, right) => left - right)

  return (
    <section
      aria-label="Replay controls"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={isPaused ? 'default' : 'outline'}
          size="sm"
          disabled={setControl.isPending}
          onClick={() => setControl.mutate({ action: isPaused ? 'play' : 'pause' })}
        >
          {isPaused ? <Play aria-hidden /> : <Pause aria-hidden />}
          {isPaused ? 'Play' : 'Pause'}
        </Button>

        <label className="flex items-center gap-2 text-sm font-medium">
          <span className="text-muted-foreground">Speed</span>
          <select
            aria-label="Replay speed"
            className="h-8 rounded-lg border border-input bg-transparent px-2 font-mono text-sm tabular-nums outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            value={speed}
            disabled={setControl.isPending}
            onChange={(event) =>
              setControl.mutate({ action: 'setSpeed', speed: Number(event.currentTarget.value) })
            }
          >
            {speedOptions.map((option) => (
              <option key={option} value={option}>
                {option}x
              </option>
            ))}
          </select>
        </label>
      </div>

      <span
        role="status"
        aria-label="Replay status"
        className={cn(
          'inline-flex items-center gap-2 rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tracking-wide',
          isPaused
            ? 'border-border bg-muted text-muted-foreground'
            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'size-1.5 rounded-full',
            isPaused ? 'bg-muted-foreground' : 'animate-pulse bg-emerald-500',
          )}
        />
        {isPaused ? 'PAUSED' : 'LIVE'}
      </span>
    </section>
  )
}
