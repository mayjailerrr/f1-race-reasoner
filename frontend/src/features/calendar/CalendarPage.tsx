import { CalendarDays } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useRace } from '@/app/race-context'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { RaceCard } from './RaceCard'
import { SeasonSelector } from './SeasonSelector'
import { useCalendar, useSeasons } from './hooks'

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
  const { season: contextSeason } = useRace()
  const seasonsQuery = useSeasons()
  const [selectedSeason, setSelectedSeason] = useState<number | null>(contextSeason)
  const seasons = seasonsQuery.data?.seasons ?? []
  const latestSeason = seasons.at(-1) ?? null
  const year = selectedSeason ?? contextSeason ?? latestSeason
  const calendarQuery = useCalendar(year)

  useEffect(() => {
    if (contextSeason !== null) {
      setSelectedSeason(contextSeason)
    }
  }, [contextSeason])

  const error = seasonsQuery.error ?? calendarQuery.error
  const message = error instanceof Error ? error.message : 'The race calendar could not be loaded.'
  const seasonsError = seasonsQuery.isError
  const calendarError = !seasonsError && calendarQuery.isError
  const calendarLoading = !seasonsError && year !== null && calendarQuery.isPending
  const data = calendarQuery.data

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
          Browse a season, choose a race, then inspect its drivers and strategy.
        </p>
      </header>

      {!seasonsError && (seasonsQuery.data || year !== null) ? (
        <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {data ? `${data.season} season` : year ? `${year} season` : 'Season calendar'}
            </h2>
            <p className="font-mono text-xs text-muted-foreground">
              {data
                ? `${data.races.length} ${data.races.length === 1 ? 'race' : 'races'}`
                : 'Loading races…'}
            </p>
          </div>
          <SeasonSelector
            seasons={seasons}
            value={year}
            onChange={setSelectedSeason}
            disabled={seasonsQuery.isPending}
          />
        </div>
      ) : null}

      {seasonsQuery.isPending || calendarLoading ? <CalendarSkeleton /> : null}

      {seasonsError || calendarError ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
          <h2 className="font-medium">Calendar could not be loaded</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      ) : null}

      {!seasonsError && !calendarError && !calendarLoading && data ? (
        data.races.length > 0 ? (
          <ol aria-label="Race calendar" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.races.map((race) => (
              <RaceCard key={race.round} race={race} season={data.season} />
            ))}
          </ol>
        ) : (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            No races are available for this season.
          </p>
        )
      ) : null}

      {!seasonsError && !calendarLoading && !data ? (
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          No seasons are available.
        </p>
      ) : null}
    </section>
  )
}
