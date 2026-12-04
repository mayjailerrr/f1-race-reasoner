import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, GitBranch, LoaderCircle, RefreshCw, ShieldQuestion } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'

import { useDrivers } from '@/features/race'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { cn } from '@/shared/lib/utils'
import { ProofTree } from './ProofTree'
import { driverName, penaltyLabel } from './format'
import {
  explainPenaltyFormSchema,
  useExplainPenalty,
  type ExplainPenaltyFormInput,
  type ExplainPenaltyFormValues,
  type PenaltyExplanation,
} from './hooks'

const selectClassName =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80'

function ExplainForm({
  onSubmit,
  isSubmitting,
}: {
  onSubmit: (values: ExplainPenaltyFormValues) => void
  isSubmitting: boolean
}) {
  const driversQuery = useDrivers()
  const drivers = driversQuery.data?.drivers ?? []
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ExplainPenaltyFormInput, unknown, ExplainPenaltyFormValues>({
    resolver: zodResolver(explainPenaltyFormSchema),
    defaultValues: {
      driver: '',
      lap: '',
    },
  })

  const selectDisabled =
    driversQuery.isPending || driversQuery.isError || drivers.length === 0 || isSubmitting
  const submitDisabled =
    isSubmitting || driversQuery.isPending || driversQuery.isError || drivers.length === 0

  return (
    <section
      aria-labelledby="penalty-form-heading"
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          <GitBranch className="size-4" aria-hidden />
        </span>
        <div>
          <h2 id="penalty-form-heading" className="font-semibold tracking-tight">
            Explain a penalty
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a driver and lap to trace the penalty decision through the Prolog proof tree.
          </p>
        </div>
      </div>

      <form
        className="mt-6 flex flex-col gap-5"
        onSubmit={handleSubmit((values) => onSubmit(values))}
        noValidate
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="penalty-driver">Driver</Label>
          <select
            id="penalty-driver"
            className={cn(selectClassName)}
            aria-invalid={Boolean(errors.driver)}
            aria-describedby={errors.driver ? 'penalty-driver-error' : undefined}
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
          {errors.driver ? (
            <p id="penalty-driver-error" role="alert" className="text-sm text-destructive">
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
          <Label htmlFor="penalty-lap">Lap</Label>
          <Controller
            control={control}
            name="lap"
            render={({ field }) => (
              <Input
                id="penalty-lap"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                placeholder="7"
                name={field.name}
                value={field.value === undefined || field.value === null ? '' : String(field.value)}
                onChange={(event) => field.onChange(event.target.value)}
                onBlur={field.onBlur}
                aria-invalid={Boolean(errors.lap)}
                aria-describedby={errors.lap ? 'penalty-lap-error' : 'penalty-lap-hint'}
              />
            )}
          />
          {errors.lap ? (
            <p id="penalty-lap-error" role="alert" className="text-sm text-destructive">
              {errors.lap.message}
            </p>
          ) : (
            <p id="penalty-lap-hint" className="text-xs text-muted-foreground">
              Any positive lap number. Laps outside the scenario return no proof.
            </p>
          )}
        </div>

        <Button type="submit" disabled={submitDisabled} className="self-start">
          {isSubmitting ? (
            <LoaderCircle className="animate-spin" aria-hidden />
          ) : (
            <GitBranch aria-hidden />
          )}
          {isSubmitting ? 'Explaining…' : 'Explain penalty'}
        </Button>
      </form>
    </section>
  )
}

function ResultEmpty() {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-8 text-center">
      <GitBranch className="size-8 text-muted-foreground" aria-hidden />
      <div>
        <h2 className="font-medium">No explanation yet</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Submit a driver and lap to see the applicable penalty and the proof tree behind it.
        </p>
      </div>
    </div>
  )
}

function ResultLoading() {
  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-lg" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-48" />
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-4/5" />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Building the proof tree…</p>
    </div>
  )
}

function ResultError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 text-destructive" aria-hidden />
        <div>
          <h2 className="font-medium">Explanation failed</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button className="mt-4" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw aria-hidden />
          Try again
        </Button>
      ) : null}
    </div>
  )
}

function NoProof({ reason }: { reason: PenaltyExplanation['reason'] }) {
  const isNotProvable = reason === 'no_proof'
  return (
    <div className="rounded-xl border border-amber-600/30 bg-amber-500/5 p-6">
      <div className="flex items-start gap-3">
        <ShieldQuestion className="mt-0.5 size-5 text-amber-700 dark:text-amber-400" aria-hidden />
        <div>
          <h2 className="font-medium">
            {isNotProvable ? 'No proof found: the goal is not provable' : 'Proof not explainable'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isNotProvable
              ? 'The engine could not derive a penalty for this driver and lap. No proof tree was produced.'
              : 'The goal is provable, but the proof tree could not be serialized for display.'}
          </p>
          <code className="mt-3 inline-block rounded bg-background/70 px-2 py-1 font-mono text-xs text-muted-foreground ring-1 ring-border">
            reason: {reason ?? 'unknown'}
          </code>
        </div>
      </div>
    </div>
  )
}

function ResultSummary({
  data,
  variables,
}: {
  data: PenaltyExplanation
  variables: ExplainPenaltyFormValues
}) {
  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          <GitBranch className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Applicable penalty
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">
            {data.penalty ? penaltyLabel(data.penalty) : 'Penalty not identified'}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>
              {driverName(variables.driver)}, lap {variables.lap}
            </span>
            {data.penalty ? (
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                {data.penalty}
              </code>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

export function PenaltyExplainer() {
  const mutation = useExplainPenalty()
  const retry = mutation.variables ? () => mutation.mutate(mutation.variables!) : undefined

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
      <ExplainForm onSubmit={mutation.mutate} isSubmitting={mutation.isPending} />

      <section
        aria-labelledby="penalty-result-heading"
        aria-live="polite"
        className="flex flex-col gap-6"
      >
        <h2 id="penalty-result-heading" className="sr-only">
          Penalty explanation result
        </h2>

        {mutation.isPending ? (
          <ResultLoading />
        ) : mutation.isError ? (
          <ResultError
            message={
              mutation.error instanceof Error
                ? mutation.error.message
                : 'The penalty explanation could not be completed.'
            }
            onRetry={retry}
          />
        ) : mutation.isSuccess && mutation.data ? (
          mutation.data.proofTree ? (
            <>
              <ResultSummary data={mutation.data} variables={mutation.variables!} />
              <div className="flex flex-col gap-3">
                <div>
                  <h3 className="font-medium">Proof tree</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Use the arrow keys to navigate, Enter or Space to expand, and Home or End to
                    jump.
                  </p>
                </div>
                <ProofTree
                  key={`${mutation.variables!.driver}-${mutation.variables!.lap}`}
                  tree={mutation.data.proofTree}
                />
              </div>
            </>
          ) : (
            <NoProof reason={mutation.data.reason} />
          )
        ) : (
          <ResultEmpty />
        )}
      </section>
    </div>
  )
}
