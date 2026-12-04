import { AlertTriangle, ChevronLeft, ChevronRight, RefreshCw, Timer } from 'lucide-react'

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
import { compoundLabel, formatRaceTime, strategyKey, strategyLabel } from './format'
import type { Strategy } from './hooks'

const COMPOUND_CLASSES: Record<string, string> = {
  soft: 'bg-red-600/15 text-red-700 ring-red-600/25 dark:text-red-400',
  medium: 'bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-400',
  hard: 'bg-zinc-500/15 text-zinc-700 ring-zinc-500/25 dark:text-zinc-300',
}

type StrategyTableProps = {
  strategies: Strategy[]
  selectedKey: string | null
  onSelect: (strategy: Strategy) => void
  isLoading: boolean
  error: Error | null
  onRetry: () => void
  page: number
  totalPages: number
  total: number
  pageSize: number
  onPreviousPage: () => void
  onNextPage: () => void
}

function StrategyTableSkeleton() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Strategy</TableHead>
          <TableHead>Pit stops</TableHead>
          <TableHead className="text-right">Time</TableHead>
          <TableHead className="w-28">
            <span className="sr-only">Action</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 8 }, (_, index) => (
          <TableRow key={index}>
            <TableCell>
              <Skeleton className="h-5 w-44" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-8" />
            </TableCell>
            <TableCell>
              <Skeleton className="ml-auto h-4 w-20" />
            </TableCell>
            <TableCell>
              <Skeleton className="ml-auto h-7 w-16" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function StrategyTableError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 text-destructive" aria-hidden />
        <div>
          <h3 className="font-medium">Strategies could not be loaded</h3>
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

function StrategyTableEmpty() {
  return (
    <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
      <Timer className="size-8 text-muted-foreground" aria-hidden />
      <div>
        <h3 className="font-medium">No legal strategies</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          The engine did not find a legal strategy for this driver.
        </p>
      </div>
    </div>
  )
}

export function StrategyTable({
  strategies,
  selectedKey,
  onSelect,
  isLoading,
  error,
  onRetry,
  page,
  totalPages,
  total,
  pageSize,
  onPreviousPage,
  onNextPage,
}: StrategyTableProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const safeTotalPages = Math.max(totalPages, 1)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="strategies-heading" className="text-lg font-semibold tracking-tight">
            Legal strategies
          </h2>
          <p className="text-sm text-muted-foreground">
            Ordered by projected race time. Select one to evaluate it.
          </p>
        </div>
        {!isLoading && !error ? (
          <span className="font-mono text-xs text-muted-foreground">{total} strategies</span>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card" aria-busy={isLoading}>
        {isLoading ? (
          <StrategyTableSkeleton />
        ) : error ? (
          <StrategyTableError message={error.message} onRetry={onRetry} />
        ) : strategies.length === 0 ? (
          <StrategyTableEmpty />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Strategy</TableHead>
                <TableHead>Pit stops</TableHead>
                <TableHead className="text-right">Time</TableHead>
                <TableHead className="w-28">
                  <span className="sr-only">Action</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {strategies.map((strategy) => {
                const key = strategyKey(strategy.strategy)
                const isSelected = selectedKey === key

                return (
                  <TableRow key={key} data-state={isSelected ? 'selected' : undefined}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {strategy.strategy.map((compound, index) => (
                          <span key={`${compound}-${index}`} className="inline-flex items-center">
                            {index > 0 ? (
                              <ChevronRight
                                className="mx-0.5 size-3 text-muted-foreground"
                                aria-hidden
                              />
                            ) : null}
                            <span
                              className={cn(
                                'inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1',
                                COMPOUND_CLASSES[compound],
                              )}
                            >
                              {compoundLabel(compound)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground">
                      {strategy.pitStops}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                      {formatRaceTime(strategy.totalTime)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant={isSelected ? 'default' : 'outline'}
                        size="sm"
                        aria-label={
                          isSelected
                            ? `Selected ${strategyLabel(strategy.strategy)}`
                            : `Select ${strategyLabel(strategy.strategy)}`
                        }
                        onClick={() => onSelect(strategy)}
                      >
                        {isSelected ? 'Selected' : 'Select'}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {!isLoading && !error && strategies.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Showing <span className="font-mono">{from}</span>–
            <span className="font-mono">{to}</span> of <span className="font-mono">{total}</span>
          </p>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={onPreviousPage}
              aria-label="Previous page"
            >
              <ChevronLeft aria-hidden />
              Previous
            </Button>
            <span className="font-mono text-xs text-muted-foreground">
              Page {page} of {safeTotalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={onNextPage}
              aria-label="Next page"
            >
              Next
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
