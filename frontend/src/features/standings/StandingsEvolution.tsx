import { useQueries } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'

import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { useSeasonRoster, type SeasonRoster } from '@/shared/f1/use-season-roster'
import {
  fetchStandingsHistory,
  standingsKeys,
  type StandingsResponse,
  type StandingsType,
} from './hooks'

const DRIVER_COLORS = ['#dc2626', '#2563eb', '#f59e0b', '#0d9488', '#7c3aed']

type EvolutionSeries = {
  key: string
  label: string
  color: string
}

type EvolutionRow = {
  round: number
  [key: string]: number | null
}

function buildSeries(
  seriesType: StandingsType,
  response: StandingsResponse | undefined,
  roster: SeasonRoster,
) {
  if (!response) {
    return []
  }

  if (seriesType === 'driver') {
    if (response.type !== 'driver') {
      return []
    }

    return [...response.standings]
      .sort((left, right) => left.position - right.position)
      .slice(0, 5)
      .flatMap((standing, index) => {
        if (standing.driver === null) {
          return []
        }

        return [
          {
            key: standing.driver,
            label: roster.driverShortName(standing.driver),
            color: DRIVER_COLORS[index] ?? DRIVER_COLORS[0],
          },
        ]
      })
  }

  if (response.type !== 'constructor') {
    return []
  }

  return [...response.standings]
    .sort((left, right) => left.position - right.position)
    .slice(0, 5)
    .flatMap((standing) => {
      if (standing.team === null) {
        return []
      }

      const team = roster.teamTheme(standing.team)

      return [{ key: standing.team, label: team.shortName, color: team.chartColor }]
    })
}

function pointsAt(response: StandingsResponse, seriesType: StandingsType, key: string) {
  if (response.type !== seriesType) {
    return null
  }

  if (response.type === 'driver') {
    return response.standings.find((standing) => standing.driver === key)?.points ?? null
  }

  return response.standings.find((standing) => standing.team === key)?.points ?? null
}

function buildRows(
  history: StandingsResponse[] | undefined,
  seriesType: StandingsType,
  series: EvolutionSeries[],
): EvolutionRow[] {
  if (!history) {
    return []
  }

  return history.map((response, index) => {
    const row: EvolutionRow = { round: response.round || index + 1 }

    for (const item of series) {
      row[item.key] = pointsAt(response, seriesType, item.key)
    }

    return row
  })
}

function EvolutionSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-hidden>
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-[320px] w-full rounded-lg" />
    </div>
  )
}

export function StandingsEvolution({ season, lastRound }: { season: number; lastRound: number }) {
  const [type, setType] = useState<StandingsType>('driver')
  const roster = useSeasonRoster(season)
  const captionId = useId()
  const [driverHistory, constructorHistory] = useQueries({
    queries: [
      {
        queryKey: standingsKeys.evolution('driver', season, lastRound),
        queryFn: () => fetchStandingsHistory('driver', season, lastRound),
        enabled: season > 0 && lastRound > 0 && type === 'driver',
      },
      {
        queryKey: standingsKeys.evolution('constructor', season, lastRound),
        queryFn: () => fetchStandingsHistory('constructor', season, lastRound),
        enabled: season > 0 && lastRound > 0 && type === 'constructor',
      },
    ],
  })
  const historyQuery = type === 'driver' ? driverHistory : constructorHistory
  const history = historyQuery.data
  const series = buildSeries(type, history?.at(-1), roster)
  const rows = buildRows(history, type, series)
  const message =
    historyQuery.error instanceof Error
      ? historyQuery.error.message
      : 'The season-long points data could not be loaded.'

  return (
    <section aria-labelledby={`${captionId}-heading`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`${captionId}-heading`} className="text-lg font-semibold tracking-tight">
            Standings evolution
          </h2>
          <p className="text-sm text-muted-foreground">
            Cumulative points for the top five after every round.
          </p>
        </div>
        <div
          role="group"
          aria-label="Standings evolution type"
          className="flex items-center gap-1 rounded-lg border bg-muted/40 p-1"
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
      </div>

      {historyQuery.isPending ? (
        <EvolutionSkeleton />
      ) : historyQuery.isError ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
          <h3 className="font-medium">Standings evolution could not be loaded</h3>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      ) : series.length === 0 || rows.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card p-5 text-sm text-muted-foreground">
          No standings evolution is available for this season.
        </p>
      ) : (
        <figure aria-labelledby={captionId} className="rounded-xl border bg-card p-4">
          <figcaption id={captionId} className="sr-only">
            Cumulative points by round for the top five{' '}
            {type === 'driver' ? 'drivers' : 'constructors'} in the {season} season.
          </figcaption>
          <div className="overflow-x-auto">
            <LineChart
              width={760}
              height={340}
              data={rows}
              margin={{ top: 8, right: 24, bottom: 8, left: 8 }}
              accessibilityLayer
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
              <XAxis
                dataKey="round"
                tick={{ fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => `R${value}`}
              />
              <YAxis
                width={48}
                allowDecimals={false}
                domain={[0, 'auto']}
                tick={{ fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(value, name) => [`${Number(value)} pts`, String(name)]}
                labelFormatter={(label) => `Round ${label}`}
                labelStyle={{ color: 'var(--foreground)' }}
                contentStyle={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '0.5rem',
                  color: 'var(--foreground)',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="line" />
              {series.map((item) => (
                <Line
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </div>
        </figure>
      )}
    </section>
  )
}
