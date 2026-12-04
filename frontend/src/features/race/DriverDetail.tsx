import { AlertTriangle, Gauge, Layers, RefreshCw, Timer, X } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Button, buttonVariants } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table'
import {
  compoundClassName,
  formatLapTime,
  formatRaceTime,
  formatStintRange,
  teamMeta,
  titleCase,
} from './format'
import { useDriver, useDriverLaps } from './hooks'

type DriverDetailProps = {
  driverId: string | null
}

function DriverDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border bg-card p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="ml-auto h-8 w-24" />
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-5 w-24" />
          <div className="overflow-hidden rounded-xl border bg-card">
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className="flex items-center justify-between border-b p-3 last:border-b-0"
              >
                <Skeleton className="h-4 w-8" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <Skeleton className="h-5 w-20" />
          <div className="overflow-hidden rounded-xl border bg-card">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="flex items-center justify-between border-b p-3 last:border-b-0"
              >
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-4 w-12" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function DriverDetailError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 text-destructive" aria-hidden />
        <div>
          <h2 className="font-medium">Driver detail could not be loaded</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
      <Button className="mt-4" variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw aria-hidden />
        Try again
      </Button>
    </div>
  )
}

function DriverDetailEmpty() {
  return (
    <div className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-8 text-center">
      <Gauge className="size-8 text-muted-foreground" aria-hidden />
      <div>
        <h2 className="font-medium">Select a driver</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Choose a driver from the table to inspect their lap times and tyre stints.
        </p>
      </div>
    </div>
  )
}

export function DriverDetail({ driverId }: DriverDetailProps) {
  const driverQuery = useDriver(driverId ?? undefined)
  const lapsQuery = useDriverLaps(driverId ?? undefined)

  if (!driverId) {
    return <DriverDetailEmpty />
  }

  if (driverQuery.isPending || lapsQuery.isPending) {
    return <DriverDetailSkeleton />
  }

  const error = driverQuery.error ?? lapsQuery.error

  if (error || !driverQuery.data || !lapsQuery.data) {
    return (
      <DriverDetailError
        message={error instanceof Error ? error.message : 'The driver detail could not be loaded.'}
        onRetry={() => {
          void driverQuery.refetch()
          void lapsQuery.refetch()
        }}
      />
    )
  }

  const driver = driverQuery.data
  const laps = lapsQuery.data.laps
  const meta = teamMeta(driver.team)
  const driverName = titleCase(driver.driver)

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-lg bg-red-600 text-lg font-semibold text-white">
              {driverName.charAt(0)}
            </span>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">{driverName}</h2>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className={`size-2 rounded-full ${meta.color}`} aria-hidden />
                {meta.label}, {laps.length} laps
              </p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-4">
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Race time</p>
              <p className="font-mono text-lg font-semibold tabular-nums">
                {formatRaceTime(driver.totalTime)}
              </p>
            </div>
            <Link
              to="/"
              aria-label="Close driver detail"
              className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
            >
              <X aria-hidden />
            </Link>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <section aria-labelledby="laps-heading" className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Timer className="size-4 text-red-600" aria-hidden />
            <h3 id="laps-heading" className="font-medium">
              Lap times
            </h3>
            <span className="ml-auto font-mono text-xs text-muted-foreground">
              {laps.length} laps
            </span>
          </div>

          <div className="max-h-96 overflow-y-auto rounded-xl border bg-card">
            {laps.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">No lap times recorded.</p>
            ) : (
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead>Lap</TableHead>
                    <TableHead className="text-right">Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {laps.map((lap) => (
                    <TableRow key={lap.lap}>
                      <TableCell className="font-mono text-muted-foreground">{lap.lap}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatLapTime(lap.time)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </section>

        <section aria-labelledby="stints-heading" className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-red-600" aria-hidden />
            <h3 id="stints-heading" className="font-medium">
              Stints
            </h3>
            <span className="ml-auto font-mono text-xs text-muted-foreground">
              {driver.stints.length}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border bg-card">
            {driver.stints.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">No stints recorded.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Compound</TableHead>
                    <TableHead>Laps</TableHead>
                    <TableHead className="text-right">Range</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {driver.stints.map((stint) => (
                    <TableRow key={`${stint.compound}-${stint.startLap}`}>
                      <TableCell>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${compoundClassName(stint.compound)}`}
                        >
                          {titleCase(stint.compound)}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {stint.endLap - stint.startLap + 1}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                        {formatStintRange(stint.startLap, stint.endLap)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
