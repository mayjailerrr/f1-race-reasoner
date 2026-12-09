import { useQueries } from '@tanstack/react-query'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useId, useMemo } from 'react'

import { useScenario } from '@/app/use-scenario'
import type { ApiScenario } from '@/shared/api/client'
import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { LapChart } from './LapChart'
import { driverKeys, fetchDriverDetail, useDrivers, type DriverDetail } from './hooks'

function LapChartSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-hidden>
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-[340px] w-full rounded-lg" />
    </div>
  )
}

export function LapChartPanel({
  season,
  round,
  scenarioOverride,
}: {
  season: number
  round: number
  scenarioOverride?: ApiScenario
}) {
  const { scenario } = useScenario()
  const headingId = useId()
  const activeScenario = scenarioOverride ?? scenario
  const driversQuery = useDrivers(season, round, activeScenario)
  const topDrivers = useMemo(
    () =>
      [...(driversQuery.data?.drivers ?? [])]
        .sort((left, right) => left.totalTime - right.totalTime)
        .slice(0, 5),
    [driversQuery.data],
  )
  const detailQueries = useQueries({
    queries: topDrivers.map((driver) => ({
      queryKey: driverKeys.detail(driver.driver, season, round, activeScenario),
      queryFn: () => fetchDriverDetail(driver.driver, season, round, activeScenario),
      staleTime: 30_000,
    })),
  })
  const details = detailQueries.flatMap((query) => (query.data ? [query.data as DriverDetail] : []))
  const isLoading = driversQuery.isPending || detailQueries.some((query) => query.isPending)
  const error = driversQuery.error ?? detailQueries.find((query) => query.error)?.error

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            Replay lap chart
          </h2>
          <p className="text-sm text-muted-foreground">
            Top five drivers by race time, with pit stops marked.
          </p>
        </div>
        <span className="font-mono text-xs text-muted-foreground">{details.length}/5 drivers</span>
      </div>

      {isLoading ? (
        <LapChartSkeleton />
      ) : error ? (
        <div className="flex flex-col items-start gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 text-destructive" aria-hidden />
            <div>
              <h3 className="font-medium">Lap chart could not be loaded</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {error instanceof Error ? error.message : 'The replay lap data is unavailable.'}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void driversQuery.refetch()
              detailQueries.forEach((query) => void query.refetch())
            }}
          >
            <RefreshCw aria-hidden />
            Try again
          </Button>
        </div>
      ) : (
        <LapChart drivers={details} season={season} />
      )}
    </section>
  )
}
