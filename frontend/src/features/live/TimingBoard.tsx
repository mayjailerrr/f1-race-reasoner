import { Activity, RefreshCw, WifiOff } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'

import { DriverCard, TyreBadge } from '@/shared/components/f1'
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
import { cn } from '@/shared/lib/utils'
import { formatGap, formatLapTime } from './format'
import {
  sortTimingRows,
  type LiveConnectionState,
  type LiveSession,
  type LiveTimingRow,
} from './useLiveStream'

function TimingBoardSkeleton() {
  return (
    <div className="flex flex-col gap-3 p-4" aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-4">
          <Skeleton className="size-7 shrink-0 rounded-md" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="ml-auto h-4 w-16" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-4 w-14" />
        </div>
      ))}
    </div>
  )
}

function TimingEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
      {icon}
      <div>
        <h3 className="font-medium">{title}</h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}

function PositionBadge({ position }: { position: number | null }) {
  return (
    <span
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums',
        position === 1 ? 'bg-red-600 text-white' : 'bg-muted text-foreground',
      )}
    >
      {position ?? '—'}
    </span>
  )
}

function TimingRow({ row }: { row: LiveTimingRow }) {
  return (
    <TableRow>
      <TableCell>
        <PositionBadge position={row.position} />
      </TableCell>
      <TableCell>
        <DriverCard
          driver={row.driver}
          team={row.team}
          number={row.driverNumber}
          variant="inline"
          className="min-w-44"
          trailing={
            row.laps !== null ? (
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                L{row.laps}
              </span>
            ) : null
          }
        />
      </TableCell>
      <TableCell className="text-right font-mono text-sm tabular-nums text-muted-foreground">
        {formatGap(row.gap, row.position)}
      </TableCell>
      <TableCell className="text-right font-mono text-sm tabular-nums">
        {row.lastLapTime === null ? '—' : formatLapTime(row.lastLapTime)}
      </TableCell>
      <TableCell>
        <TyreBadge compound={row.compound} age={row.tyreAge} showName />
      </TableCell>
    </TableRow>
  )
}

export function TimingBoard({
  session,
  rows,
  connection,
  error,
  onReconnect,
  paused = false,
}: {
  session: LiveSession | null
  rows: LiveTimingRow[]
  connection: LiveConnectionState
  error: string | null
  onReconnect: () => void
  paused?: boolean
}) {
  const sortedRows = useMemo(() => sortTimingRows(rows), [rows])
  const isConnecting = connection === 'connecting' && !session

  return (
    <section aria-labelledby="timing-heading" className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="timing-heading" className="text-lg font-semibold tracking-tight">
            Timing board
          </h2>
          <p className="text-sm text-muted-foreground">
            Ordered by position. Updates arrive from the live stream.
          </p>
        </div>
        {session && sortedRows.length > 0 ? (
          <span className="font-mono text-xs text-muted-foreground">
            {sortedRows.length} drivers
          </span>
        ) : null}
      </div>

      <div className="relative overflow-hidden rounded-xl border bg-card" aria-busy={isConnecting}>
        {paused ? (
          <div
            aria-hidden
            data-testid="timing-board-paused-overlay"
            className="pointer-events-none absolute inset-0 z-10 bg-background/60 backdrop-blur-[1px]"
          />
        ) : null}
        {isConnecting ? (
          <TimingBoardSkeleton />
        ) : sortedRows.length > 0 ? (
          <Table aria-label="Timing board">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-14">
                  Pos
                </TableHead>
                <TableHead scope="col">Driver</TableHead>
                <TableHead scope="col" className="text-right">
                  Gap
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Last lap
                </TableHead>
                <TableHead scope="col">Tyre</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.map((row) => (
                <TimingRow key={row.driverNumber} row={row} />
              ))}
            </TableBody>
          </Table>
        ) : !session ? (
          connection === 'reconnecting' ? (
            <TimingEmptyState
              icon={<RefreshCw className="size-8 text-amber-600 dark:text-amber-400" aria-hidden />}
              title="Reconnecting to live timing"
              description={error ?? 'The stream dropped. The page will reconnect automatically.'}
            />
          ) : connection === 'offline' ? (
            <TimingEmptyState
              icon={<WifiOff className="size-8 text-muted-foreground" aria-hidden />}
              title="Live timing is offline"
              description={error ?? 'No live session is available right now.'}
              action={
                <Button type="button" variant="outline" size="sm" onClick={onReconnect}>
                  <RefreshCw aria-hidden />
                  Try again
                </Button>
              }
            />
          ) : (
            <TimingEmptyState
              icon={<Activity className="size-8 text-muted-foreground" aria-hidden />}
              title="No live session is available"
              description="The stream is connected, but no session metadata has arrived yet."
            />
          )
        ) : (
          <TimingEmptyState
            icon={<Activity className="size-8 text-muted-foreground" aria-hidden />}
            title="Waiting for timing data"
            description="The session is connected. Timing rows will appear as the stream updates."
          />
        )}
      </div>
    </section>
  )
}
