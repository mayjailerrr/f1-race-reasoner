import { Trophy } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { ConstructorStandings } from './ConstructorStandings'
import { DriverStandings } from './DriverStandings'
import { useStandings, type StandingsType } from './hooks'

function StandingsSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-hidden>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-4">
          <Skeleton className="size-7 shrink-0 rounded-md" />
          <Skeleton className="h-5 w-52" />
          <Skeleton className="ml-auto h-4 w-12" />
          <Skeleton className="h-4 w-10" />
        </div>
      ))}
    </div>
  )
}

export function StandingsPage() {
  const [type, setType] = useState<StandingsType>('driver')
  const { data, isPending, isError, error } = useStandings(type)
  const message =
    error instanceof Error ? error.message : 'The championship standings could not be loaded.'

  return (
    <section
      aria-labelledby="standings-heading"
      className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 sm:py-16"
    >
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Trophy className="size-4" aria-hidden />
          <code className="font-mono">/standings</code>
        </div>
        <h1
          id="standings-heading"
          className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
        >
          Standings
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Championship points computed from the final classified positions in every cached race.
        </p>
      </header>

      <div
        role="group"
        aria-label="Standings type"
        className="inline-flex w-fit items-center gap-1 rounded-lg bg-muted p-1"
      >
        <Button
          type="button"
          size="sm"
          variant={type === 'driver' ? 'default' : 'ghost'}
          aria-pressed={type === 'driver'}
          onClick={() => setType('driver')}
        >
          Drivers
        </Button>
        <Button
          type="button"
          size="sm"
          variant={type === 'constructor' ? 'default' : 'ghost'}
          aria-pressed={type === 'constructor'}
          onClick={() => setType('constructor')}
        >
          Constructors
        </Button>
      </div>

      {isPending ? <StandingsSkeleton /> : null}

      {isError ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
          <h2 className="font-medium">Standings could not be loaded</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      ) : null}

      {data ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b px-5 py-4">
            <h2 className="text-lg font-semibold tracking-tight">
              {data.season ? `${data.season} season` : 'Cached season'}
            </h2>
            <p className="font-mono text-xs text-muted-foreground">
              {data.standings.length} {data.type === 'driver' ? 'drivers' : 'constructors'}
            </p>
          </div>
          {data.type === 'driver' ? (
            <DriverStandings season={data.season} standings={data.standings} />
          ) : (
            <ConstructorStandings season={data.season} standings={data.standings} />
          )}
        </div>
      ) : null}
    </section>
  )
}
