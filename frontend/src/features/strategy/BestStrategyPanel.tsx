import { AlertCircle, Info, RefreshCw, Trophy } from 'lucide-react'

import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { CompoundChips } from './CompoundChips'
import { formatRaceTime } from './format'
import { useBestStrategy } from './hooks'

const LIMITATIONS_URL =
  'https://github.com/mayjailerrr/f1-race-reasoner/blob/main/docs/rules.md#4-meta-interpreter-limitations'

function BestStrategyLoading() {
  return (
    <div
      className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-muted/40 p-3"
      aria-busy="true"
    >
      <div className="flex gap-2">
        <Skeleton className="h-6 w-16 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <Skeleton className="h-6 w-20" />
    </div>
  )
}

export function BestStrategyPanel({ driver }: { driver: string }) {
  const query = useBestStrategy(driver)
  const error = query.isError
    ? query.error instanceof Error
      ? query.error
      : new Error('The optimal strategy could not be loaded.')
    : null
  const isLoading = Boolean(driver) && query.isPending

  return (
    <section
      aria-label="Best legal strategy"
      aria-busy={isLoading}
      className="rounded-xl border bg-card p-5"
    >
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          <Trophy className="size-4" aria-hidden />
        </span>
        <div>
          <h2 className="font-semibold tracking-tight">Best legal strategy</h2>
          <p className="text-xs text-muted-foreground">Optimal total race time</p>
        </div>
      </div>

      <div aria-live="polite">
        {isLoading ? (
          <BestStrategyLoading />
        ) : error ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 p-3"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <p className="text-sm text-muted-foreground">{error.message}</p>
            </div>
            <Button
              className="mt-3"
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
            >
              <RefreshCw aria-hidden />
              Try again
            </Button>
          </div>
        ) : query.data ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-3">
            <CompoundChips strategy={query.data.strategy} />
            <p className="font-mono text-lg font-semibold tabular-nums">
              {formatRaceTime(query.data.time)}
            </p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            {driver
              ? 'No optimal strategy is available for this driver.'
              : 'Select a driver to see the optimal legal strategy.'}
          </p>
        )}
      </div>

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          Explanation not available for this query. See{' '}
          <a
            href={LIMITATIONS_URL}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline underline-offset-2 hover:text-red-700 dark:hover:text-red-400"
          >
            docs/rules.md §4
          </a>{' '}
          — <code className="font-mono">best_strategy/3</code> relies on an opaque{' '}
          <code className="font-mono">findall/3</code>.
        </span>
      </p>
    </section>
  )
}
