import { CalendarDays } from 'lucide-react'

import { Skeleton } from '@/shared/components/ui/skeleton'
import { RaceCard } from './RaceCard'
import { useCalendar } from './hooks'

function CalendarSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-44 rounded-xl" />
      ))}
    </div>
  )
}

export function CalendarPage() {
  const { data, isPending, isError, error } = useCalendar()
  const message = error instanceof Error ? error.message : 'The race calendar could not be loaded.'

  return (
    <section
      aria-labelledby="calendar-heading"
      className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 sm:py-16"
    >
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <CalendarDays className="size-4" aria-hidden />
          <code className="font-mono">/calendar</code>
        </div>
        <h1
          id="calendar-heading"
          className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
        >
          Calendar
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Every race weekend cached from OpenF1, ordered from the first round to the last.
        </p>
      </header>

      {isPending ? <CalendarSkeleton /> : null}

      {isError ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
          <h2 className="font-medium">Calendar could not be loaded</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      ) : null}

      {data ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b pb-3">
            <h2 className="text-lg font-semibold tracking-tight">
              {data.season ? `${data.season} season` : 'Cached season'}
            </h2>
            <p className="font-mono text-xs text-muted-foreground">
              {data.races.length} {data.races.length === 1 ? 'race' : 'races'}
            </p>
          </div>

          {data.races.length > 0 ? (
            <ol aria-label="Race calendar" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.races.map((race) => (
                <RaceCard key={race.sessionKey} race={race} season={data.season} />
              ))}
            </ol>
          ) : (
            <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
              No races have been cached yet. Run the ingester with a season selected.
            </p>
          )}
        </>
      ) : null}
    </section>
  )
}
