import { Flag } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { useRace } from '@/app/race-context'
import { useCurrentLiveSession } from '@/features/live/hooks'
import type { ApiScenario } from '@/shared/api/client'
import { useWeatherTimeline } from '@/shared/api/weather'
import { ScenarioBadge } from '@/shared/components/scenario-badge'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { WeatherBadge, WeatherTimeline, conditionAtLap } from '@/shared/f1'
import { DriverDetail } from './DriverDetail'
import { DriverList } from './DriverList'
import { LapChartPanel } from './LapChartPanel'

function RaceWeatherPanel({ scenario }: { scenario: ApiScenario }) {
  const weatherQuery = useWeatherTimeline(scenario)
  const entries = weatherQuery.data?.weather ?? []
  const totalLaps = entries.reduce((max, entry) => Math.max(max, entry.lap), 0)

  if (weatherQuery.isPending) {
    return (
      <section
        aria-label="Weather timeline"
        aria-busy="true"
        className="rounded-xl border bg-card p-5 sm:p-6"
      >
        <h2 className="font-semibold tracking-tight">Weather timeline</h2>
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-14 flex-1" />
          <Skeleton className="h-14 flex-1" />
          <Skeleton className="h-14 flex-1" />
        </div>
      </section>
    )
  }

  if (entries.length === 0) {
    return null
  }

  return (
    <section
      aria-labelledby="race-weather-heading"
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="race-weather-heading" className="font-semibold tracking-tight">
            Weather timeline
          </h2>
          <p className="text-sm text-muted-foreground">
            Track conditions by lap for the selected scenario.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono">Lap 1</span>
          <WeatherBadge condition={conditionAtLap(entries, 1)} size="sm" />
        </div>
      </div>
      <WeatherTimeline entries={entries} totalLaps={totalLaps} className="mt-4" />
    </section>
  )
}

function RacePageContent({ season, round }: { season: number; round: number }) {
  const [searchParams] = useSearchParams()
  const { race, scenario } = useRace()
  const selectedDriverId = searchParams.get('driver')
  const liveSessionQuery = useCurrentLiveSession(season, round)
  // Only a replay from the selected season replaces the selected race, and a
  // weather scenario always shows the static race so its timeline and
  // compound guidance stay available.
  const replaySession =
    scenario === 'dry' &&
    liveSessionQuery.data?.source === 'replay' &&
    liveSessionQuery.data.year === season
      ? liveSessionQuery.data
      : null
  const scenarioOverride = replaySession ? 'live' : undefined
  const activeScenario = scenarioOverride ?? scenario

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
        {replaySession ? (
          <p className="text-sm font-medium text-foreground">
            {replaySession.sessionName} · {replaySession.location ?? replaySession.countryName} ·{' '}
            {replaySession.year}
          </p>
        ) : race ? (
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

      <RaceWeatherPanel scenario={activeScenario} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
        <DriverList
          season={season}
          round={round}
          selectedDriverId={selectedDriverId}
          scenarioOverride={scenarioOverride}
        />
        <DriverDetail
          season={season}
          round={round}
          driverId={selectedDriverId}
          scenarioOverride={scenarioOverride}
        />
      </div>

      {replaySession ? (
        <LapChartPanel season={season} round={round} scenarioOverride="live" />
      ) : null}
    </section>
  )
}

export function RacePage() {
  const { season, round } = useRace()

  if (season === null || round === null) {
    return null
  }

  return <RacePageContent season={season} round={round} />
}
