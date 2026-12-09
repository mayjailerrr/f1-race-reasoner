import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, LoaderCircle, Scale } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'

import { useDrivers } from '@/features/race'
import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { cn } from '@/shared/lib/utils'
import { driverName } from './format'
import { legalityFormSchema, type LegalityFormInput, type LegalityFormValues } from './hooks'

type LegalityFormProps = {
  season: number
  round: number
  onSubmit: (values: LegalityFormValues) => void
  isSubmitting: boolean
}

const selectClassName =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80'

export function LegalityForm({ season, round, onSubmit, isSubmitting }: LegalityFormProps) {
  const driversQuery = useDrivers(season, round)
  const roster = useSeasonRoster(season)
  const drivers = driversQuery.data?.drivers ?? []
  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<LegalityFormInput, unknown, LegalityFormValues>({
    resolver: zodResolver(legalityFormSchema),
    defaultValues: {
      driver: '',
      lap: '',
    },
  })
  const selectedDriver = watch('driver')

  const driverSelectDisabled =
    driversQuery.isPending || driversQuery.isError || drivers.length === 0 || isSubmitting

  return (
    <section
      aria-labelledby="legality-form-heading"
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          <Scale className="size-4" aria-hidden />
        </span>
        <div>
          <h2 id="legality-form-heading" className="font-semibold tracking-tight">
            Check a lap
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a driver and a lap number. The engine will return every rule violation it finds.
          </p>
        </div>
      </div>

      <form
        className="mt-6 flex flex-col gap-5"
        onSubmit={handleSubmit((values) => onSubmit(values))}
        noValidate
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="legality-driver">Driver</Label>
          <select
            id="legality-driver"
            className={cn(selectClassName)}
            aria-invalid={Boolean(errors.driver)}
            aria-describedby={errors.driver ? 'legality-driver-error' : undefined}
            disabled={driverSelectDisabled}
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
            <p id="legality-driver-error" role="alert" className="text-sm text-destructive">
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
          <Label htmlFor="legality-lap">Lap</Label>
          <Controller
            control={control}
            name="lap"
            render={({ field }) => (
              <Input
                id="legality-lap"
                type="number"
                inputMode="numeric"
                min={1}
                max={15}
                step={1}
                placeholder="3"
                name={field.name}
                value={field.value === undefined || field.value === null ? '' : String(field.value)}
                onChange={(event) => field.onChange(event.target.value)}
                onBlur={field.onBlur}
                aria-invalid={Boolean(errors.lap)}
                aria-describedby={errors.lap ? 'legality-lap-error' : 'legality-lap-hint'}
              />
            )}
          />
          {errors.lap ? (
            <p id="legality-lap-error" role="alert" className="text-sm text-destructive">
              {errors.lap.message}
            </p>
          ) : (
            <p id="legality-lap-hint" className="text-xs text-muted-foreground">
              Laps are numbered 1 to 15.
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={
            isSubmitting || driversQuery.isPending || driversQuery.isError || drivers.length === 0
          }
          className="self-start"
        >
          {isSubmitting ? (
            <LoaderCircle className="animate-spin" aria-hidden />
          ) : (
            <Scale aria-hidden />
          )}
          {isSubmitting ? 'Checking…' : 'Check legality'}
        </Button>
      </form>
    </section>
  )
}
