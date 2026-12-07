import { Flag } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

import { useRace } from '@/app/race-context'
import { useCurrentLiveSession } from '@/features/live/hooks'
import { ScenarioBadge } from '@/shared/components/scenario-badge'
import { buttonVariants } from '@/shared/components/ui/button'
import { DriverDetail } from './DriverDetail'
import { DriverList } from './DriverList'
import { LapChartPanel } from './LapChartPanel'

function RaceSelectionPrompt() {
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Flag className="size-4" aria-hidden />
          <code className="font-mono">/race</code>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Select a race
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Choose a season and round from the calendar to inspect drivers, lap times, and tyre
          stints.
        </p>
        <Link to="/calendar" className={buttonVariants({ variant: 'default', size: 'sm' })}>
          Browse calendar
        </Link>
      </div>
    </section>
  )
}

export function RacePage() {
  const [searchParams] = useSearchParams()
  const selectedDriverId = searchParams.get('driver')
  const { season, round, race, scenario } = useRace()
  const liveSessionQuery = useCurrentLiveSession()
  const replaySession = liveSessionQuery.data?.source === 'replay' ? liveSessionQuery.data : null
  const scenarioOverride = replaySession ? 'live' : undefined

  if (season === null || round === null) {
    return <RaceSelectionPrompt />
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Flag className="size-4" aria-hidden />
          <code className="font-mono">/</code>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Race</h1>
          {replaySession ? (
            <span className="inline-flex items-center rounded-full border border-red-600/30 bg-red-600/10 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400">
              Replay · {replaySession.circuitShortName ?? replaySession.location ?? 'Session'}
            </span>
          ) : (
            <ScenarioBadge scenario={scenario} />
          )}
        </div>
        {race ? (
          <p className="text-sm font-medium text-foreground">
            {race.raceName} · Round {race.round} · {race.circuit}
          </p>
        ) : (
          <p className="text-sm font-medium text-muted-foreground">
            Season {season} · Round {round}
          </p>
        )}
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Select a driver to inspect their lap times and tyre stints from the current race.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
        <DriverList selectedDriverId={selectedDriverId} scenarioOverride={scenarioOverride} />
        <DriverDetail driverId={selectedDriverId} scenarioOverride={scenarioOverride} />
      </div>

      {replaySession ? <LapChartPanel scenarioOverride="live" /> : null}
    </section>
  )
}
