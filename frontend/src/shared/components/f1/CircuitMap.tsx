import { useId } from 'react'

import { getCircuit, pointAtProgress } from '@/shared/f1/circuits'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { cn } from '@/shared/lib/utils'

export type CircuitMapDriver = {
  driver: string
  team?: string | null
  number?: number | null
  position?: number | null
  progress: number
}

export type CircuitMapProps = {
  circuitName?: string | null
  drivers: CircuitMapDriver[]
  season?: number | null
  className?: string
}

export function CircuitMap({ circuitName, drivers, season, className }: CircuitMapProps) {
  const roster = useSeasonRoster(season)
  const circuit = getCircuit(circuitName)
  const displayName = circuitName?.trim() || circuit.name
  const headingId = useId()
  const gradientId = `circuit-map-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const start = circuit.points[0]

  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex flex-col gap-4 rounded-xl border bg-card p-5', className)}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            Circuit map
          </h2>
          <p className="text-sm text-muted-foreground">
            {displayName} · {circuit.location} · approximate running order
          </p>
        </div>
        <span className="font-mono text-xs text-muted-foreground">{drivers.length} drivers</span>
      </div>

      <div className="rounded-lg bg-muted/30 p-2">
        <svg
          role="img"
          aria-label={`${displayName} circuit map with ${drivers.length} driver positions`}
          viewBox={circuit.viewBox}
          className="h-auto w-full overflow-visible"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--foreground)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--foreground)" stopOpacity="0.04" />
            </linearGradient>
          </defs>

          <path
            d={circuit.path}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={24}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={circuit.path}
            fill="none"
            stroke="var(--foreground)"
            strokeOpacity={0.24}
            strokeWidth={2}
            strokeDasharray="5 7"
            strokeLinecap="round"
          />

          {circuit.sectorSplits.map((split) => {
            const point = pointAtProgress(circuit.points, split)
            return (
              <circle
                key={split}
                cx={point.x}
                cy={point.y}
                r={4}
                fill="var(--background)"
                stroke="var(--muted-foreground)"
                strokeWidth={2}
              />
            )
          })}

          {start ? (
            <circle
              cx={start.x}
              cy={start.y}
              r={7}
              fill="none"
              stroke="var(--foreground)"
              strokeOpacity={0.45}
              strokeWidth={2}
            />
          ) : null}

          {drivers.map((driver) => {
            const profile = roster.driverProfile(driver.driver)
            const team = roster.teamTheme(driver.team ?? profile?.team)
            const point = pointAtProgress(circuit.points, driver.progress)
            const name = roster.driverShortName(driver.driver)
            const code = profile?.code ?? name.slice(0, 3).toUpperCase()

            return (
              <g
                key={`${driver.driver}-${driver.number ?? ''}`}
                transform={`translate(${point.x} ${point.y})`}
              >
                <title>
                  {name}
                  {driver.position ? ` · P${driver.position}` : ''}
                </title>
                <circle
                  data-testid="circuit-driver-dot"
                  r={11}
                  fill={team.chartColor}
                  stroke="var(--card)"
                  strokeWidth={2.5}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={7}
                  fill={team.onPrimary}
                  className="pointer-events-none select-none font-mono font-bold"
                >
                  {code}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {drivers.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Waiting for driver positions. The circuit map updates with the live timing feed.
        </p>
      ) : (
        <ul aria-label="Driver positions on circuit" className="flex flex-wrap gap-2">
          {drivers.map((driver) => {
            const profile = roster.driverProfile(driver.driver)
            const team = roster.teamTheme(driver.team ?? profile?.team)

            return (
              <li
                key={`${driver.driver}-${driver.number ?? ''}-legend`}
                className="flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-1 text-xs"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: team.chartColor }}
                  aria-hidden
                />
                <span className="font-medium">{roster.driverShortName(driver.driver)}</span>
                {driver.position !== null && driver.position !== undefined ? (
                  <span className="font-mono text-muted-foreground">P{driver.position}</span>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
