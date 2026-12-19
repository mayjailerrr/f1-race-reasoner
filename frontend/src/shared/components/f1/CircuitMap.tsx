import { useEffect, useId, useMemo, useReducer } from 'react'

import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import {
  buildSpeedProfile,
  lapProgressAt,
  pointAtProgress,
  progressAtElapsed,
  useCircuitMap,
  type CircuitDefinition,
  type CircuitPoint,
  type CircuitSpeedProfile,
} from '@/shared/f1/circuits'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { cn } from '@/shared/lib/utils'

export type CircuitMapDriver = {
  driver: string
  team?: string | null
  number?: number | null
  position?: number | null
  progress?: number
  lapStartedAt?: string | null
  lapDuration?: number | null
}

export type CircuitMapProps = {
  circuitName?: string | null
  drivers: CircuitMapDriver[]
  season?: number | null
  className?: string
  sessionStart?: string | null
  getSimNow?: () => number | null
  animationActive?: boolean
}

const LANE_OFFSET = 5

function normalAtProgress(points: readonly CircuitPoint[], progress: number): CircuitPoint {
  const delta = 0.002
  const before = pointAtProgress(points, progress - delta)
  const after = pointAtProgress(points, progress + delta)
  const dx = after.x - before.x
  const dy = after.y - before.y
  const length = Math.hypot(dx, dy)

  if (length === 0) {
    return { x: 0, y: 0 }
  }

  return { x: -dy / length, y: dx / length }
}

function laneForPosition(position: number | null | undefined, index: number): number {
  const place = Math.max(0, (position ?? index + 1) - 1)
  return (place % 3) - 1
}

function CircuitDriverLayer({
  circuit,
  drivers,
  roster,
  speedProfile,
  sessionStartMs,
  getSimNow,
  animationActive,
}: {
  circuit: CircuitDefinition
  drivers: CircuitMapDriver[]
  roster: ReturnType<typeof useSeasonRoster>
  speedProfile: CircuitSpeedProfile
  sessionStartMs: number | null
  getSimNow?: () => number | null
  animationActive: boolean
}) {
  const [, forceFrame] = useReducer((value: number) => value + 1, 0)

  useEffect(() => {
    if (!animationActive || !getSimNow || typeof requestAnimationFrame !== 'function') {
      return
    }

    let frameId = 0
    const tick = () => {
      forceFrame()
      frameId = requestAnimationFrame(tick)
    }

    frameId = requestAnimationFrame(tick)

    return () => cancelAnimationFrame(frameId)
  }, [animationActive, getSimNow])

  const simNow = getSimNow?.() ?? null

  return (
    <>
      {drivers.map((driver, index) => {
        const profile = roster.driverProfile(driver.driver)
        const team = roster.teamTheme(driver.team ?? profile?.team)
        const lapProgress = lapProgressAt(driver, simNow, sessionStartMs)
        const progress =
          lapProgress === null
            ? (driver.progress ?? 0)
            : progressAtElapsed(speedProfile, lapProgress)
        const point = pointAtProgress(circuit.points, progress)
        const normal = normalAtProgress(circuit.points, progress)
        const lane = laneForPosition(driver.position, index) * LANE_OFFSET
        const name = roster.driverShortName(driver.driver)
        const code = profile?.code ?? name.slice(0, 3).toUpperCase()

        return (
          <g
            key={`${driver.driver}-${driver.number ?? ''}`}
            data-progress={progress.toFixed(4)}
            transform={`translate(${point.x + normal.x * lane} ${point.y + normal.y * lane})`}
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
    </>
  )
}

export function CircuitMap({
  circuitName,
  drivers,
  season,
  className,
  sessionStart,
  getSimNow,
  animationActive = false,
}: CircuitMapProps) {
  const roster = useSeasonRoster(season)
  const CircuitSvg = useCircuitMap(circuitName)
  const circuit = CircuitSvg
  const displayName = circuitName?.trim() || circuit.circuitName
  const headingId = useId()
  const start = circuit.points[0]
  const speedProfile = useMemo(() => buildSpeedProfile(circuit.points), [circuit])
  const sessionStartMs = useMemo(() => {
    if (!sessionStart) {
      return null
    }

    const parsed = Date.parse(sessionStart)
    return Number.isFinite(parsed) ? parsed : null
  }, [sessionStart])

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
        <CircuitSvg
          role="img"
          aria-label={`${displayName} circuit map with ${drivers.length} driver positions`}
        >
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

          <CircuitDriverLayer
            circuit={circuit}
            drivers={drivers}
            roster={roster}
            speedProfile={speedProfile}
            sessionStartMs={sessionStartMs}
            getSimNow={getSimNow}
            animationActive={animationActive}
          />
        </CircuitSvg>
      </div>

      {drivers.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Waiting for driver positions. The circuit map updates with the live timing feed.
        </p>
      ) : (
        <ul aria-label="Driver positions on circuit" className="flex flex-wrap gap-2">
          {drivers.map((driver) => (
            <li
              key={`${driver.driver}-${driver.number ?? ''}-legend`}
              className="flex items-center gap-1.5 rounded-full border bg-background py-1 pr-2.5 pl-1 text-xs"
            >
              <DriverAvatar driver={driver.driver} team={driver.team} season={season} size="sm" />
              <span className="font-medium">{roster.driverShortName(driver.driver)}</span>
              {driver.position !== null && driver.position !== undefined ? (
                <span className="font-mono text-muted-foreground">P{driver.position}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
