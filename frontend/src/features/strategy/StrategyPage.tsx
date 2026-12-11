import {
  AlertCircle,
  Check,
  Layers,
  Plus,
  Radio,
  RefreshCw,
  Timer,
  TrendingUp,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ChangeEvent } from 'react'

import { useRace } from '@/app/race-context'
import { useScenario } from '@/app/use-scenario'
import { useLiveSession } from '@/features/live/hooks'
import { useDriver, useDrivers, type Stint } from '@/features/race'
import { formatStintRange } from '@/features/race/format'
import { useWeatherTimeline } from '@/shared/api/weather'
import { DriverCard, TyreBadge } from '@/shared/components/f1'
import { ScenarioBadge } from '@/shared/components/scenario-badge'
import { Button } from '@/shared/components/ui/button'
import { Label } from '@/shared/components/ui/label'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { cn } from '@/shared/lib/utils'
import { BestStrategyPanel } from './BestStrategyPanel'
import { CompoundChips } from './CompoundChips'
import { StrategyBuilder } from './StrategyBuilder'
import { StrategyComparisonChart, type ComparisonStrategy } from './StrategyComparisonChart'
import { StrategyTable } from './StrategyTable'
import { formatRaceTime, strategyKey, strategyLabel } from './format'
import {
  useEvaluateStrategy,
  useLegalStrategies,
  useLegalStrategiesLive,
  type Compound,
  type Strategy,
} from './hooks'

const PAGE_SIZE = 20
const MAX_COMPARISON = 5

function evaluableCompounds(strategy: Strategy): Compound[] | null {
  if (strategy.strategy.includes('unknown')) {
    return null
  }

  return strategy.strategy as Compound[]
}

const selectClassName =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80'

function SelectedStrategyPanel({
  selected,
  evaluation,
  isEvaluating,
  evaluationError,
  onRetry,
  onAdd,
  canAdd,
  addDisabledReason,
}: {
  selected: Strategy | null
  evaluation: { totalTime: number; pitStops: number } | undefined
  isEvaluating: boolean
  evaluationError: Error | null
  onRetry: () => void
  onAdd: () => void
  canAdd: boolean
  addDisabledReason: string | null
}) {
  if (!selected) {
    return (
      <section
        aria-label="Selected strategy evaluation"
        className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-6 text-center"
      >
        <Timer className="size-8 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="font-medium">Select a strategy</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick a row in the table to evaluate its total race time and pit stops.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section
      aria-label="Selected strategy evaluation"
      aria-live="polite"
      className="rounded-xl border bg-card p-5"
    >
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Selected strategy
      </p>
      <div className="mt-1">
        <CompoundChips strategy={selected.strategy} />
      </div>

      {isEvaluating ? (
        <div className="mt-5 flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-8 w-full" />
          <p className="text-sm text-muted-foreground">Evaluating strategy…</p>
        </div>
      ) : evaluationError ? (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-destructive/20 bg-destructive/5 p-3"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <p className="text-sm text-muted-foreground">{evaluationError.message}</p>
          </div>
          <Button className="mt-3" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw aria-hidden />
            Try again
          </Button>
        </div>
      ) : evaluation ? (
        <div className="mt-5">
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-muted/50 p-3">
              <dt className="text-xs text-muted-foreground">Total time</dt>
              <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">
                {formatRaceTime(evaluation.totalTime)}
              </dd>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <dt className="text-xs text-muted-foreground">Pit stops</dt>
              <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">
                {evaluation.pitStops}
              </dd>
            </div>
          </dl>

          <Button className="mt-4 w-full" onClick={onAdd} disabled={!canAdd}>
            <Plus aria-hidden />
            Add to comparison
          </Button>
          {!canAdd && addDisabledReason ? (
            <p className="mt-2 text-xs text-muted-foreground">{addDisabledReason}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function ComparisonPanel({
  items,
  onRemove,
}: {
  items: ComparisonStrategy[]
  onRemove: (key: string) => void
}) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="size-4 text-red-600" aria-hidden />
          <h2 className="font-semibold tracking-tight">Comparison</h2>
        </div>
        <span className="font-mono text-xs text-muted-foreground">
          {items.length} / {MAX_COMPARISON}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Evaluate a strategy, then add it here. Up to {MAX_COMPARISON} strategies can be compared.
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2" aria-label="Strategies in comparison">
          {items.map((item) => {
            const key = strategyKey(item.strategy)
            return (
              <li
                key={key}
                className="flex items-center gap-3 rounded-lg border bg-background/50 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <CompoundChips strategy={item.strategy} />
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    {formatRaceTime(item.totalTime)}, {item.pitStops} pit
                    {item.pitStops === 1 ? '' : 's'}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${strategyLabel(item.strategy)} from comparison`}
                  onClick={() => onRemove(key)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {items.length >= 2 ? (
        <div className="mt-4">
          <StrategyComparisonChart items={items} />
        </div>
      ) : (
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Check className="size-3.5" aria-hidden />
          Add {2 - items.length} more strateg{items.length === 1 ? 'y' : 'ies'} to render the chart.
        </p>
      )}
    </div>
  )
}

function CompletedStintsPanel({
  stints,
  isLoading,
  error,
}: {
  stints: Stint[]
  isLoading: boolean
  error: Error | null
}) {
  return (
    <section
      aria-label="Stints already done"
      aria-busy={isLoading}
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex items-center gap-2">
        <Layers className="size-4 text-red-600" aria-hidden />
        <h2 className="font-semibold tracking-tight">Stints already done</h2>
        {!isLoading && !error ? (
          <span className="ml-auto font-mono text-xs text-muted-foreground">{stints.length}</span>
        ) : null}
      </div>

      {isLoading ? (
        <div className="mt-4 flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-3/4" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <p className="text-sm text-muted-foreground">{error.message}</p>
        </div>
      ) : stints.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No stints are complete yet.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {stints.map((stint) => (
            <li
              key={`${stint.compound}-${stint.startLap}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2"
            >
              <TyreBadge compound={stint.compound} showName />
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {formatStintRange(stint.startLap, stint.endLap)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function StrategyPageContent({ season, round }: { season: number; round: number }) {
  const { scenario } = useScenario()
  const liveSession = useLiveSession(season, round)
  // The live feed only has one weather state. A weather scenario therefore
  // takes precedence so the compound guidance stays demonstrable while a
  // replay cache is present.
  const liveMode = liveSession.isLive && scenario === 'dry'
  const liveLap = liveMode ? liveSession.currentLap : null
  const liveResolved = liveSession.isResolved
  const roster = useSeasonRoster(season)
  const driversQuery = useDrivers(season, round)
  const drivers = useMemo(() => driversQuery.data?.drivers ?? [], [driversQuery.data])
  const [driverId, setDriverId] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Strategy | null>(null)
  const [comparison, setComparison] = useState<ComparisonStrategy[]>([])
  const weatherQuery = useWeatherTimeline(scenario, { enabled: !liveMode })
  const weatherEntries = weatherQuery.data?.weather ?? []
  const weatherLaps = weatherEntries.reduce((max, entry) => Math.max(max, entry.lap), 0)
  const evaluate = useEvaluateStrategy(season, round, liveMode ? 'live' : undefined)
  const offlineStrategiesQuery = useLegalStrategies(driverId, page, PAGE_SIZE, season, round, {
    enabled: liveResolved && !liveMode,
  })
  const liveStrategiesQuery = useLegalStrategiesLive(
    driverId,
    liveLap,
    page,
    PAGE_SIZE,
    season,
    round,
    { enabled: liveMode },
  )
  const strategiesQuery = liveMode ? liveStrategiesQuery : offlineStrategiesQuery
  const driverDetailQuery = useDriver(driverId || undefined, season, round, 'live', {
    enabled: liveMode,
  })
  const completedStints = useMemo(
    () =>
      liveLap === null
        ? []
        : (driverDetailQuery.data?.stints ?? []).filter((stint) => stint.endLap <= liveLap),
    [driverDetailQuery.data, liveLap],
  )
  const stintsError = driverDetailQuery.error instanceof Error ? driverDetailQuery.error : null

  useEffect(() => {
    if (!driverId && drivers.length > 0) {
      setDriverId(drivers[0]!.driver)
    }
  }, [driverId, drivers])

  const selectedDriver = drivers.find((driver) => driver.driver === driverId)
  const selectedKey = selected ? strategyKey(selected.strategy) : null
  const evaluationError = evaluate.error instanceof Error ? evaluate.error : null
  const comparisonKeys = new Set(comparison.map((item) => strategyKey(item.strategy)))
  const isDuplicate = selected ? comparisonKeys.has(strategyKey(selected.strategy)) : false
  const canAdd =
    Boolean(selected && evaluate.data) && !isDuplicate && comparison.length < MAX_COMPARISON
  const addDisabledReason =
    comparison.length >= MAX_COMPARISON
      ? `You can compare at most ${MAX_COMPARISON} strategies. Remove one first.`
      : isDuplicate
        ? 'This strategy is already in the comparison.'
        : null

  function handleDriverChange(event: ChangeEvent<HTMLSelectElement>) {
    setDriverId(event.target.value)
    setPage(1)
    setSelected(null)
    setComparison([])
    evaluate.reset()
  }

  function handleSelect(strategy: Strategy) {
    setSelected(strategy)
    const compounds = evaluableCompounds(strategy)
    if (compounds) {
      evaluate.mutate(compounds)
    }
  }

  function handleAdd() {
    if (!selected || !evaluate.data || !canAdd) {
      return
    }
    setComparison((current) => [
      ...current,
      {
        strategy: selected.strategy,
        totalTime: evaluate.data.totalTime,
        pitStops: evaluate.data.pitStops,
      },
    ])
  }

  function handleRemove(key: string) {
    setComparison((current) => current.filter((item) => strategyKey(item.strategy) !== key))
  }

  const strategiesError = strategiesQuery.isError
    ? strategiesQuery.error instanceof Error
      ? strategiesQuery.error
      : new Error('The strategy list could not be loaded.')
    : null

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Timer className="size-4" aria-hidden />
          <code className="font-mono">/strategy</code>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Strategy
          </h1>
          {liveMode ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-600/30 bg-red-600/10 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400">
              <Radio className="size-3.5" aria-hidden />
              LIVE · Lap {liveLap ?? '—'}
            </span>
          ) : (
            <ScenarioBadge scenario={scenario} />
          )}
        </div>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Browse the legal pit stop strategies for a driver, evaluate one, and compare the projected
          total race times side by side.
        </p>
      </header>

      {liveMode ? (
        <CompletedStintsPanel
          stints={completedStints}
          isLoading={driverDetailQuery.isPending}
          error={stintsError}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-start">
        <div className="flex flex-col gap-6">
          <div className="rounded-xl border bg-card p-5 sm:p-6">
            <div className="flex flex-col gap-2">
              <Label htmlFor="strategy-driver">Driver</Label>
              <select
                id="strategy-driver"
                className={cn(selectClassName)}
                value={driverId}
                onChange={handleDriverChange}
                disabled={driversQuery.isPending || driversQuery.isError}
              >
                <option value="">
                  {driversQuery.isPending ? 'Loading drivers…' : 'Select a driver'}
                </option>
                {drivers.map((driver) => (
                  <option key={driver.driver} value={driver.driver}>
                    {roster.driverFullName(driver.driver)}
                  </option>
                ))}
              </select>
            </div>

            {selectedDriver ? (
              <DriverCard
                driver={selectedDriver.driver}
                team={selectedDriver.team}
                season={season}
                className="mt-4"
              />
            ) : null}

            {driversQuery.isError ? (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm"
              >
                <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden />
                <span className="text-muted-foreground">
                  {driversQuery.error instanceof Error
                    ? driversQuery.error.message
                    : 'Drivers could not be loaded.'}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="ml-auto"
                  onClick={() => void driversQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : null}
          </div>

          <BestStrategyPanel
            driver={driverId}
            season={season}
            round={round}
            live={liveMode}
            liveLap={liveLap}
            enabled={liveResolved}
          />

          {!liveMode ? (
            <StrategyBuilder
              timeline={weatherEntries}
              totalLaps={weatherLaps || 15}
              isLoading={weatherQuery.isPending}
            />
          ) : null}

          <StrategyTable
            strategies={strategiesQuery.data?.strategies ?? []}
            selectedKey={selectedKey}
            onSelect={handleSelect}
            isLoading={
              driversQuery.isPending ||
              strategiesQuery.isPending ||
              strategiesQuery.isFetching ||
              !liveResolved
            }
            error={strategiesError}
            onRetry={() => void strategiesQuery.refetch()}
            page={page}
            totalPages={strategiesQuery.data?.totalPages ?? 0}
            total={strategiesQuery.data?.total ?? 0}
            pageSize={PAGE_SIZE}
            onPreviousPage={() => setPage((current) => Math.max(1, current - 1))}
            onNextPage={() =>
              setPage((current) =>
                Math.min(strategiesQuery.data?.totalPages ?? current, current + 1),
              )
            }
          />
        </div>

        <aside className="flex flex-col gap-6">
          <SelectedStrategyPanel
            selected={selected}
            evaluation={evaluate.data}
            isEvaluating={evaluate.isPending}
            evaluationError={evaluationError}
            onRetry={() => {
              const compounds = selected ? evaluableCompounds(selected) : null
              if (compounds) {
                evaluate.mutate(compounds)
              }
            }}
            onAdd={handleAdd}
            canAdd={canAdd}
            addDisabledReason={addDisabledReason}
          />

          <ComparisonPanel items={comparison} onRemove={handleRemove} />
        </aside>
      </div>
    </section>
  )
}

export function StrategyPage() {
  const { season, round } = useRace()

  if (season === null || round === null) {
    return null
  }

  return <StrategyPageContent season={season} round={round} />
}
