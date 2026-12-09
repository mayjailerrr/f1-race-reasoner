import { RefreshCw, Scale, ShieldAlert, ShieldCheck } from 'lucide-react'

import { useRace } from '@/app/race-context'
import { useScenario } from '@/app/use-scenario'
import { ScenarioBadge } from '@/shared/components/scenario-badge'
import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { LegalityForm } from './LegalityForm'
import { ViolationList } from './ViolationList'
import { driverName } from './format'
import { useCheckLegality, type LegalityFormValues, type LegalityResponse } from './hooks'

function ResultEmpty() {
  return (
    <div className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-8 text-center">
      <Scale className="size-8 text-muted-foreground" aria-hidden />
      <div>
        <h2 className="font-medium">No check yet</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Submit a driver and lap to see whether the lap was legal and which violations were found.
        </p>
      </div>
    </div>
  )
}

function ResultLoading() {
  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-lg" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Checking legality…</p>
    </div>
  )
}

function ResultError({ message, onRetry }: { message: string; onRetry: (() => void) | undefined }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 size-5 text-destructive" aria-hidden />
        <div>
          <h2 className="font-medium">Legality check failed</h2>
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

function ResultSuccess({
  response,
  variables,
  season,
}: {
  response: LegalityResponse
  variables: LegalityFormValues
  season: number
}) {
  const isLegal = response.legal

  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span
          className={
            isLegal
              ? 'grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-400'
              : 'grid size-10 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive'
          }
        >
          {isLegal ? (
            <ShieldCheck className="size-5" aria-hidden />
          ) : (
            <ShieldAlert className="size-5" aria-hidden />
          )}
        </span>
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Result
          </p>
          <h2
            className={
              isLegal
                ? 'text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400'
                : 'text-2xl font-semibold tracking-tight text-destructive'
            }
          >
            {isLegal ? 'Legal' : 'Not legal'}
          </h2>
          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <DriverAvatar driver={variables.driver} season={season} size="sm" />
            <span>
              {driverName(variables.driver)}, lap {variables.lap}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <h3 className="mb-2 text-sm font-medium">Violations</h3>
        <ViolationList violations={response.violations} />
      </div>
    </div>
  )
}

function LegalityPageContent({ season, round }: { season: number; round: number }) {
  const { scenario } = useScenario()
  const mutation = useCheckLegality()
  const retry = mutation.variables ? () => mutation.mutate(mutation.variables!) : undefined

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Scale className="size-4" aria-hidden />
          <code className="font-mono">/legality</code>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Legality
          </h1>
          <ScenarioBadge scenario={scenario} />
        </div>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Ask the reasoning engine whether a lap was legal. The result lists every rule violation
          found for that driver and lap.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
        <LegalityForm
          season={season}
          round={round}
          onSubmit={mutation.mutate}
          isSubmitting={mutation.isPending}
        />

        <section aria-labelledby="legality-result-heading" aria-live="polite">
          <h2 id="legality-result-heading" className="sr-only">
            Legality result
          </h2>
          {mutation.isPending ? (
            <ResultLoading />
          ) : mutation.isError ? (
            <ResultError
              message={
                mutation.error instanceof Error
                  ? mutation.error.message
                  : 'The legality check could not be completed.'
              }
              onRetry={retry}
            />
          ) : mutation.isSuccess && mutation.data ? (
            <ResultSuccess
              response={mutation.data}
              variables={mutation.variables!}
              season={season}
            />
          ) : (
            <ResultEmpty />
          )}
        </section>
      </div>
    </section>
  )
}

export function LegalityPage() {
  const { season, round } = useRace()

  if (season === null || round === null) {
    return null
  }

  return <LegalityPageContent season={season} round={round} />
}
