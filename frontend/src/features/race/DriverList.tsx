import { AlertTriangle, ChevronRight, RefreshCw, Users } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table'
import { formatRaceTime, teamMeta, titleCase } from './format'
import { useDrivers } from './hooks'

type DriverListProps = {
  selectedDriverId: string | null
}

function DriverListSkeleton() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Driver</TableHead>
          <TableHead>Team</TableHead>
          <TableHead className="text-right">Time</TableHead>
          <TableHead className="w-10">
            <span className="sr-only">View</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 5 }, (_, index) => (
          <TableRow key={index}>
            <TableCell>
              <Skeleton className="h-4 w-24" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-20" />
            </TableCell>
            <TableCell>
              <Skeleton className="ml-auto h-4 w-16" />
            </TableCell>
            <TableCell>
              <Skeleton className="ml-auto size-4" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function DriverListError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 p-5">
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
    <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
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

export function DriverList({ selectedDriverId }: DriverListProps) {
  const driversQuery = useDrivers()
  const drivers = driversQuery.data?.drivers ?? []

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

      <div className="overflow-hidden rounded-xl border bg-card">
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Driver</TableHead>
                <TableHead>Team</TableHead>
                <TableHead className="text-right">Time</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">View</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drivers.map((driver) => {
                const meta = teamMeta(driver.team)
                const isSelected = selectedDriverId === driver.driver
                const detailHref = `/?driver=${encodeURIComponent(driver.driver)}`

                return (
                  <TableRow key={driver.driver} data-state={isSelected ? 'selected' : undefined}>
                    <TableCell>
                      <Link
                        to={detailHref}
                        aria-current={isSelected ? 'true' : undefined}
                        className="font-medium transition-colors hover:text-red-700 dark:hover:text-red-400"
                      >
                        {titleCase(driver.driver)}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <span className={`size-2 rounded-full ${meta.color}`} aria-hidden />
                        {meta.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                      {formatRaceTime(driver.totalTime)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        to={detailHref}
                        aria-label={`View ${titleCase(driver.driver)} lap times`}
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <ChevronRight className="size-4" aria-hidden />
                      </Link>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </section>
  )
}
