import { Trophy } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useRace } from '@/app/race-context'
import { useSeasonCalendar } from '@/shared/api/catalogue'
import { buttonVariants } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { EmptyState } from '@/shared/ui/EmptyState'
import { ConstructorStandings } from './ConstructorStandings'
import { DriverStandings } from './DriverStandings'
import { RoundSlider } from './RoundSlider'
import { StandingsEvolution } from './StandingsEvolution'
import { useStandings, type StandingsResponse, type StandingsType } from './hooks'

function StandingsSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-hidden>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-4">
          <Skeleton className="size-7 shrink-0 rounded-md" />
          <Skeleton className="h-5 w-52" />
          <Skeleton className="ml-auto h-4 w-12" />
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 w-10" />
        </div>
      ))}
    </div>
  )
}

function StandingsPanel({
  type,
  data,
  isPending,
  isError,
  message,
}: {
  type: StandingsType
  data: StandingsResponse | undefined
  isPending: boolean
  isError: boolean
  message: string
}) {
  if (isPending) {
    return <StandingsSkeleton />
  }

  if (isError) {
    return (
      <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
        <h2 className="font-medium">Standings could not be loaded</h2>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      </div>
    )
  }

  if (!data || data.type !== type) {
    return null
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            {data.season ? `${data.season} season` : 'Cached season'}
          </h2>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">After round {data.round}</p>
        </div>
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
  )
}

export function StandingsPage() {
  const { season, round, race, setRace } = useRace()
  const [type, setType] = useState<StandingsType>('driver')
  const calendarQuery = useSeasonCalendar(season)
  const standingsQuery = useStandings(type, season, round)
  const message =
    standingsQuery.error instanceof Error
      ? standingsQuery.error.message
      : 'The championship standings could not be loaded.'

  if (season === null || round === null) {
    return (
      <EmptyState
        title="Pick a race in the calendar"
        description="Choose a race to see the championship standings after that round."
        illustration={<Trophy className="size-7" />}
        action={
          <Link to="/calendar" className={buttonVariants({ variant: 'default', size: 'sm' })}>
            Go to calendar
          </Link>
        }
      />
    )
  }

  const lastRound = calendarQuery.data?.races.length ?? round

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
          Driver and constructor championship tables after any round of the selected season.
        </p>
      </header>

      <RoundSlider
        round={round}
        maxRound={lastRound}
        raceName={race?.raceName}
        onChange={(nextRound) => setRace(season, nextRound)}
        className="max-w-2xl"
      />

      <Tabs
        value={type}
        onValueChange={(value) => {
          if (value === 'driver' || value === 'constructor') {
            setType(value)
          }
        }}
        className="gap-5"
      >
        <TabsList aria-label="Championship standings">
          <TabsTrigger value="driver">Drivers</TabsTrigger>
          <TabsTrigger value="constructor">Constructors</TabsTrigger>
        </TabsList>

        <TabsContent value="driver">
          {type === 'driver' ? (
            <StandingsPanel
              type="driver"
              data={standingsQuery.data}
              isPending={standingsQuery.isPending}
              isError={standingsQuery.isError}
              message={message}
            />
          ) : null}
        </TabsContent>
        <TabsContent value="constructor">
          {type === 'constructor' ? (
            <StandingsPanel
              type="constructor"
              data={standingsQuery.data}
              isPending={standingsQuery.isPending}
              isError={standingsQuery.isError}
              message={message}
            />
          ) : null}
        </TabsContent>
      </Tabs>

      {calendarQuery.isPending ? null : (
        <StandingsEvolution season={season} lastRound={lastRound} />
      )}
    </section>
  )
}
