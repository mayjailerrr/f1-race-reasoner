import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, LoaderCircle } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Controller, useForm } from 'react-hook-form'

import { useDrivers } from '@/features/race'
import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { cn } from '@/shared/lib/utils'
import { driverName } from './format'
import {
  explainDriverLapFormSchema,
  type ExplainDriverLapFormInput,
  type ExplainDriverLapFormValues,
} from './hooks'

const selectClassName =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80'

export function DriverLapExplainForm({
  season,
  round,
  idPrefix,
  heading,
  description,
  submitLabel,
  headingIcon,
  submitIcon,
  onSubmit,
  isSubmitting,
  live = false,
  liveLap = null,
}: {
  season: number
  round: number
  idPrefix: string
  heading: string
  description: string
  submitLabel: string
  headingIcon: ReactNode
  submitIcon: ReactNode
  onSubmit: (values: ExplainDriverLapFormValues) => void
  isSubmitting: boolean
  live?: boolean
  liveLap?: number | null
}) {
  const driversQuery = useDrivers(season, round)
  const roster = useSeasonRoster(season)
  const drivers = driversQuery.data?.drivers ?? []
  const headingId = `${idPrefix}-heading`
  const driverId = `${idPrefix}-driver`
  const lapId = `${idPrefix}-lap`
  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ExplainDriverLapFormInput, unknown, ExplainDriverLapFormValues>({
    resolver: zodResolver(explainDriverLapFormSchema),
    defaultValues: {
      driver: '',
      lap: '',
    },
  })
  const selectedDriver = watch('driver')

  useEffect(() => {
    if (live && liveLap !== null) {
      setValue('lap', liveLap)
    }
  }, [live, liveLap, setValue])

  const selectDisabled =
    driversQuery.isPending || driversQuery.isError || drivers.length === 0 || isSubmitting
  const submitDisabled =
    isSubmitting ||
    driversQuery.isPending ||
    driversQuery.isError ||
    drivers.length === 0 ||
    (live && liveLap === null)

  return (
    <section aria-labelledby={headingId} className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          {headingIcon}
        </span>
        <div>
          <h2 id={headingId} className="font-semibold tracking-tight">
            {heading}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>

      <form
        className="mt-6 flex flex-col gap-5"
        onSubmit={handleSubmit((values) =>
          onSubmit(live && liveLap !== null ? { ...values, lap: liveLap } : values),
        )}
        noValidate
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor={driverId}>Driver</Label>
          <select
            id={driverId}
            className={cn(selectClassName)}
            aria-invalid={Boolean(errors.driver)}
            aria-describedby={errors.driver ? `${driverId}-error` : undefined}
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
            <p id={`${driverId}-error`} role="alert" className="text-sm text-destructive">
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

        <div className="flex flex-col gap-2">
          <Label htmlFor={lapId}>Lap</Label>
          <Controller
            control={control}
            name="lap"
            render={({ field }) => (
              <Input
                id={lapId}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                placeholder="7"
                name={field.name}
                value={
                  live
                    ? liveLap === null
                      ? ''
                      : String(liveLap)
                    : field.value === undefined || field.value === null
                      ? ''
                      : String(field.value)
                }
                onChange={(event) => field.onChange(event.target.value)}
                onBlur={field.onBlur}
                disabled={live}
                aria-invalid={Boolean(errors.lap)}
                aria-describedby={errors.lap ? `${lapId}-error` : `${lapId}-hint`}
              />
            )}
          />
          {errors.lap ? (
            <p id={`${lapId}-error`} role="alert" className="text-sm text-destructive">
              {errors.lap.message}
            </p>
          ) : (
            <p id={`${lapId}-hint`} className="text-xs text-muted-foreground">
              {live
                ? 'The current live lap is used automatically.'
                : 'Any positive lap number. Laps outside the scenario return no proof.'}
            </p>
          )}
        </div>

        <Button type="submit" disabled={submitDisabled} className="self-start">
          {isSubmitting ? <LoaderCircle className="animate-spin" aria-hidden /> : submitIcon}
          {isSubmitting ? 'Explaining…' : submitLabel}
        </Button>
      </form>
    </section>
  )
}
