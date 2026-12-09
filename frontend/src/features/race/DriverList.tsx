import { AlertTriangle, RefreshCw, Users } from 'lucide-react'
import { Link } from 'react-router-dom'

import { useRaceSearchParams } from '@/app/race-context'
import type { ApiScenario } from '@/shared/api/client'
import { DriverCard } from '@/shared/components/f1'
import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { cn } from '@/shared/lib/utils'
import { formatRaceTime } from './format'
import { useDrivers } from './hooks'

type DriverListProps = {
  season: number
  round: number
  selectedDriverId: string | null
  scenarioOverride?: ApiScenario
}

function DriverListSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-[4.75rem] w-full rounded-xl" />
      ))}
    </div>
  )
}

function DriverListError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 text-destructive" aria-hidden />
        <div>
          <h3 className="font-medium">Drivers could not be loaded</h3>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw aria-hidden />
        Try again
      </Button>
    </div>
  )
}

function DriverListEmpty() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-5 py-12 text-center">
      <Users className="size-8 text-muted-foreground" aria-hidden />
      <div>
        <h3 className="font-medium">No drivers found</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          The race scenario does not contain any driver entries.
        </p>
      </div>
    </div>
  )
}

export function DriverList({ season, round, selectedDriverId, scenarioOverride }: DriverListProps) {
  const driversQuery = useDrivers(season, round, scenarioOverride)
  const roster = useSeasonRoster(season)
  const drivers = driversQuery.data?.drivers ?? []
  const raceParams = useRaceSearchParams()

  return (
    <section aria-labelledby="drivers-heading" className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="drivers-heading" className="text-lg font-semibold tracking-tight">
            Drivers
          </h2>
          <p className="text-sm text-muted-foreground">Select a driver to inspect their race.</p>
        </div>
        {driversQuery.data ? (
          <span className="font-mono text-xs text-muted-foreground">
            {driversQuery.data.drivers.length} drivers
          </span>
        ) : null}
      </div>

      {driversQuery.isPending ? (
        <DriverListSkeleton />
      ) : driversQuery.isError ? (
        <DriverListError
          message={
            driversQuery.error instanceof Error
              ? driversQuery.error.message
              : 'The driver list could not be loaded.'
          }
          onRetry={() => void driversQuery.refetch()}
        />
      ) : drivers.length === 0 ? (
        <DriverListEmpty />
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Drivers">
          {drivers.map((driver) => {
            const isSelected = selectedDriverId === driver.driver
            const detailParams = new URLSearchParams(raceParams)
            detailParams.set('driver', driver.driver)
            const detailHref = `/?${detailParams.toString()}`
            const name = roster.driverFullName(driver.driver)

            return (
              <li key={driver.driver}>
                <Link
                  to={detailHref}
                  aria-current={isSelected ? 'true' : undefined}
                  aria-label={`View ${name} lap times`}
                  className={cn(
                    'block rounded-xl transition-colors',
                    isSelected
                      ? 'ring-2 ring-red-600/60 ring-offset-2 ring-offset-background'
                      : 'hover:bg-muted/40',
                  )}
                >
                  <DriverCard
                    driver={driver.driver}
                    team={driver.team}
                    season={season}
                    trailing={
                      <span className="font-mono text-sm tabular-nums text-muted-foreground">
                        {formatRaceTime(driver.totalTime)}
                      </span>
                    }
                  />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
