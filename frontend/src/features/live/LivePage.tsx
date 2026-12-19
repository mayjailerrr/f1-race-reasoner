import { Radio } from 'lucide-react'
import { useMemo } from 'react'

import { useRace } from '@/app/race-context'
import { CircuitMap } from '@/shared/components/f1'
import {
  WeatherBadge,
  WeatherTimeline,
  conditionAtLap,
  type WeatherCondition,
  type WeatherTimelineEntry,
} from '@/shared/f1'
import { RaceControlPanel } from './RaceControlPanel'
import { ReplayControls } from './ReplayControls'
import { SessionHeader } from './SessionHeader'
import { TimingBoard } from './TimingBoard'
import { useLiveSession, useReplayControl } from './hooks'
import { sortTimingRows, useLiveStream, useReplayClock } from './useLiveStream'
import { buildLiveWeatherTimeline } from './weather'

function LiveWeatherPanel({
  entries,
  currentLap,
  currentCondition,
}: {
  entries: ReadonlyArray<WeatherTimelineEntry>
  currentLap: number | null
  currentCondition: WeatherCondition | null
}) {
  const condition = currentCondition ?? conditionAtLap(entries, currentLap ?? 1)

  return (
    <section
      aria-labelledby="live-weather-heading"
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="live-weather-heading" className="font-semibold tracking-tight">
            Track weather
          </h2>
          <p className="text-sm text-muted-foreground">
            Live condition plus every weather change reported on race control.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono">Lap {currentLap ?? '—'}</span>
          <WeatherBadge condition={condition} size="sm" />
        </div>
      </div>
      <WeatherTimeline
        entries={entries}
        totalLaps={currentLap ?? undefined}
        activeLap={currentLap}
        className="mt-4"
      />
    </section>
  )
}

function LivePageContent({ season, round }: { season: number; round: number }) {
  const { connection, session, clock, timing, events, penalties, error, reconnect } = useLiveStream(
    season,
    round,
  )
  const liveInfo = useLiveSession(season, round)
  const replayControl = useReplayControl()
  const replayPaused = replayControl.data?.state === 'paused'
  const replaySpeed = replayControl.data?.speed ?? 10
  const getSimNow = useReplayClock(clock, replaySpeed, replayPaused)
  const animationActive = clock !== null && !replayPaused
  const weatherTimeline = useMemo(
    () => buildLiveWeatherTimeline(events, liveInfo.weather, liveInfo.currentLap),
    [events, liveInfo.currentLap, liveInfo.weather],
  )
  const circuitDrivers = useMemo(() => {
    const sortedRows = sortTimingRows(timing)

    return sortedRows.map((row, index) => ({
      driver: row.driver ?? String(row.driverNumber),
      team: row.team,
      number: row.driverNumber,
      position: row.position,
      progress: sortedRows.length === 0 ? 0 : 0.04 + (index / sortedRows.length) * 0.92,
      lapStartedAt: row.lapStartedAt ?? null,
      lapDuration: row.lapDuration ?? null,
    }))
  }, [timing])

  return (
    <section
      aria-labelledby="live-heading"
      className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 sm:py-16"
    >
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Radio className="size-4" aria-hidden />
          <code className="font-mono">/live</code>
        </div>
        <h1
          id="live-heading"
          className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
        >
          Live timing
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Follow the latest cached session as the timing board updates. Race-control penalties
          arrive with the proof tree behind each decision.
        </p>
      </header>

      <SessionHeader
        session={session}
        connection={connection}
        error={error}
        onReconnect={reconnect}
      />

      <LiveWeatherPanel
        entries={weatherTimeline}
        currentLap={liveInfo.currentLap}
        currentCondition={liveInfo.weather?.condition ?? null}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <CircuitMap
            circuitName={session?.circuitShortName ?? session?.location}
            drivers={circuitDrivers}
            season={season}
            sessionStart={session?.dateStart ?? null}
            getSimNow={getSimNow}
            animationActive={animationActive}
          />
          <ReplayControls />
          <TimingBoard
            session={session}
            rows={timing}
            connection={connection}
            error={error}
            onReconnect={reconnect}
            paused={replayPaused}
          />
        </div>
        <RaceControlPanel penalties={penalties} events={events} season={season} round={round} />
      </div>
    </section>
  )
}

export function LivePage() {
  const { season, round } = useRace()

  if (season === null || round === null) {
    return null
  }

  return <LivePageContent season={season} round={round} />
}
