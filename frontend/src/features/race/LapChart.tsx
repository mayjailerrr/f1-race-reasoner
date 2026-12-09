import { useId } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import type { DriverDetail } from './hooks'
import { buildLapChartData, buildPitStopMarkers } from './lapChartData'

export function LapChart({ drivers, season }: { drivers: DriverDetail[]; season?: number | null }) {
  const captionId = useId()
  const roster = useSeasonRoster(season)
  const rows = buildLapChartData(drivers)
  const pitStops = buildPitStopMarkers(drivers, rows, {
    teamColor: roster.teamColor,
    driverShortName: roster.driverShortName,
  })
  const maxPosition = Math.max(drivers.length, 1)

  if (drivers.length === 0) {
    return (
      <p className="rounded-xl border border-dashed bg-card p-5 text-sm text-muted-foreground">
        No replay lap data is available yet.
      </p>
    )
  }

  return (
    <figure aria-labelledby={captionId} className="rounded-xl border bg-card p-4">
      <figcaption id={captionId} className="mb-3 text-sm text-muted-foreground">
        <span className="sr-only">Position by lap chart for the top five drivers. </span>
        Positions are estimated from cumulative lap times. Dots mark pit stops.
      </figcaption>
      <div className="overflow-x-auto">
        <LineChart
          width={720}
          height={340}
          data={rows}
          margin={{ top: 8, right: 24, bottom: 8, left: 8 }}
          accessibilityLayer
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis
            dataKey="lap"
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => `L${value}`}
          />
          <YAxis
            reversed
            width={44}
            domain={[1, maxPosition]}
            allowDecimals={false}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => `P${value}`}
          />
          <Tooltip
            formatter={(value, name) => [`P${Number(value)}`, String(name)]}
            labelFormatter={(label) => `Lap ${label}`}
            labelStyle={{ color: 'var(--foreground)' }}
            contentStyle={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: '0.5rem',
              color: 'var(--foreground)',
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} iconType="line" />
          {drivers.map((driver) => (
            <Line
              key={driver.driver}
              type="monotone"
              dataKey={driver.driver}
              name={roster.driverShortName(driver.driver)}
              stroke={roster.teamColor(driver.team)}
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
          {pitStops.map((stop) => (
            <ReferenceDot
              key={`${stop.driver}-${stop.lap}`}
              x={stop.lap}
              y={stop.position}
              r={4}
              fill={stop.color}
              stroke="var(--background)"
              strokeWidth={1.5}
              ifOverflow="extendDomain"
            />
          ))}
        </LineChart>
      </div>
      <ul className="sr-only" aria-label="Pit stops shown on the lap chart">
        {pitStops.map((stop) => (
          <li key={`${stop.driver}-${stop.lap}-summary`}>
            {stop.name} pit stop on lap {stop.lap}
          </li>
        ))}
      </ul>
    </figure>
  )
}
