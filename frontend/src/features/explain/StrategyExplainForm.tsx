import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, GitBranch, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'

import { useScenario } from '@/app/use-scenario'
import { useDrivers } from '@/features/race'
import { useWeatherTimeline } from '@/shared/api/weather'
import { Input } from '@/shared/components/ui/input'
import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { Button } from '@/shared/components/ui/button'
import { Label } from '@/shared/components/ui/label'
import { CompoundPicker, WeatherBadge, WeatherTimeline, conditionAtLap } from '@/shared/f1'
import { cn } from '@/shared/lib/utils'
import { driverName } from './format'
import {
  explainStrategyFormSchema,
  type ExplainStrategyFormInput,
  type ExplainStrategyFormValues,
} from './hooks'

const selectClassName =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80'

export function StrategyExplainForm({
  season,
  round,
  onSubmit,
  isSubmitting,
}: {
  season: number
  round: number
  onSubmit: (values: ExplainStrategyFormValues) => void
  isSubmitting: boolean
}) {
  const driversQuery = useDrivers(season, round)
  const roster = useSeasonRoster(season)
  const drivers = driversQuery.data?.drivers ?? []
  const { scenario } = useScenario()
  const weatherQuery = useWeatherTimeline(scenario)
  const weatherEntries = weatherQuery.data?.weather ?? []
  const [weatherLap, setWeatherLap] = useState(1)
  const condition = conditionAtLap(weatherEntries, weatherLap)
  const totalLaps = weatherEntries.reduce((max, entry) => Math.max(max, entry.lap), 0) || 15
  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ExplainStrategyFormInput, unknown, ExplainStrategyFormValues>({
    resolver: zodResolver(explainStrategyFormSchema),
    defaultValues: {
      driver: '',
      stint1: 'soft',
      stint2: 'hard',
      stint3: '',
    },
  })
  const selectedDriver = watch('driver')

  function handleWeatherLapChange(value: string) {
    const parsed = Number(value)

    if (!Number.isInteger(parsed) || parsed < 1) {
      setWeatherLap(1)
      return
    }

    setWeatherLap(Math.min(parsed, Math.max(totalLaps, 1)))
  }

  const selectDisabled =
    driversQuery.isPending || driversQuery.isError || drivers.length === 0 || isSubmitting
  const submitDisabled = selectDisabled
  const strategyError = errors.stint1?.message ?? errors.stint2?.message ?? errors.stint3?.message

  return (
    <section
      aria-labelledby="strategy-explain-heading"
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          <GitBranch className="size-4" aria-hidden />
        </span>
        <div>
          <h2 id="strategy-explain-heading" className="font-semibold tracking-tight">
            Explain a strategy
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a driver and two or three stints to trace the legal_strategy/2 proof tree.
          </p>
        </div>
      </div>

      <form
        className="mt-6 flex flex-col gap-5"
        onSubmit={handleSubmit((values) => onSubmit(values))}
        noValidate
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="strategy-explain-driver">Driver</Label>
          <select
            id="strategy-explain-driver"
            className={cn(selectClassName)}
            aria-invalid={Boolean(errors.driver)}
            aria-describedby={errors.driver ? 'strategy-explain-driver-error' : undefined}
            disabled={selectDisabled}
            {...register('driver')}
          >
            <option value="">
              {driversQuery.isPending ? 'Loading drivers…' : 'Select a driver'}
            </option>
            {drivers.map((driver) => (
              <option key={driver.driver} value={driver.driver}>
                {driverName(driver.driver)}
              </option>
            ))}
          </select>
          {selectedDriver ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-2.5 py-1.5 text-sm">
              <DriverAvatar driver={selectedDriver} season={season} size="sm" />
              <span className="font-medium">{roster.driverFullName(selectedDriver)}</span>
            </div>
          ) : null}
          {errors.driver ? (
            <p id="strategy-explain-driver-error" role="alert" className="text-sm text-destructive">
              {errors.driver.message}
            </p>
          ) : null}
          {driversQuery.isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm"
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
          {driversQuery.isSuccess && drivers.length === 0 ? (
            <p role="alert" className="text-sm text-destructive">
              No drivers are available for this race.
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex w-28 flex-col gap-2">
              <Label htmlFor="strategy-weather-lap">Conditions at lap</Label>
              <Input
                id="strategy-weather-lap"
                type="number"
                inputMode="numeric"
                min={1}
                max={Math.max(totalLaps, 1)}
                step={1}
                value={String(weatherLap)}
                onChange={(event) => handleWeatherLapChange(event.target.value)}
              />
            </div>
            <WeatherBadge condition={condition} />
            <p className="text-xs text-muted-foreground">
              Off-family compounds are legal but lose time; warnings show the cost.
            </p>
          </div>
          <WeatherTimeline
            entries={weatherEntries}
            totalLaps={totalLaps}
            activeLap={weatherLap}
            onSelectLap={setWeatherLap}
            label="Weather timeline for the strategy"
          />
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">Stints</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Controller
              control={control}
              name="stint1"
              render={({ field }) => (
                <CompoundPicker
                  id="strategy-stint-1"
                  label="Stint 1"
                  value={field.value}
                  condition={condition}
                  onChange={field.onChange}
                />
              )}
            />
            <Controller
              control={control}
              name="stint2"
              render={({ field }) => (
                <CompoundPicker
                  id="strategy-stint-2"
                  label="Stint 2"
                  value={field.value}
                  condition={condition}
                  onChange={field.onChange}
                />
              )}
            />
            <Controller
              control={control}
              name="stint3"
              render={({ field }) => (
                <CompoundPicker
                  id="strategy-stint-3"
                  label="Stint 3 (optional)"
                  value={field.value ?? ''}
                  condition={condition}
                  onChange={field.onChange}
                  allowEmpty
                />
              )}
            />
          </div>
          {strategyError ? (
            <p role="alert" className="text-sm text-destructive">
              {strategyError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Use two or three stints and at least two different compounds.
            </p>
          )}
        </fieldset>

        <Button type="submit" disabled={submitDisabled} className="self-start">
          {isSubmitting ? (
            <LoaderCircle className="animate-spin" aria-hidden />
          ) : (
            <GitBranch aria-hidden />
          )}
          {isSubmitting ? 'Explaining…' : 'Explain strategy'}
        </Button>
      </form>
    </section>
  )
}
