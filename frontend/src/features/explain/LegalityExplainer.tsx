import { Scale } from 'lucide-react'

import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import { DriverLapExplainForm } from './DriverLapExplainForm'
import {
  ExplanationEmpty,
  ExplanationError,
  ExplanationLoading,
  ExplanationNoProof,
} from './ExplanationStates'
import { ProofTreePanel } from './ProofTreePanel'
import { driverName } from './format'
import {
  useExplainLegality,
  useExplainLegalityV2,
  useVersionedMutation,
  type ExplainDriverLapFormValues,
} from './hooks'
import { proofNodeBoundGoal, type ProofVersion } from './proofNode'

function LegalitySummary({
  goal,
  variables,
  season,
}: {
  goal: string
  variables: ExplainDriverLapFormValues
  season: number
}) {
  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">
          <Scale className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Legality query
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">Fully legal lap</h2>
          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <DriverAvatar driver={variables.driver} season={season} size="sm" />
            <span>
              {driverName(variables.driver)}, lap {variables.lap}
            </span>
          </div>
          <code className="mt-2 inline-block break-all rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
            {goal}
          </code>
        </div>
      </div>
    </div>
  )
}

export function LegalityExplainer({
  version = 'v1',
  season,
  round,
  live = false,
  liveLap = null,
}: {
  version?: ProofVersion
  season: number
  round: number
  live?: boolean
  liveLap?: number | null
}) {
  const scenarioOverride = live ? 'live' : undefined
  const v1Mutation = useExplainLegality(season, round, scenarioOverride)
  const v2Mutation = useExplainLegalityV2(season, round, scenarioOverride)
  const mutation = useVersionedMutation(version, v1Mutation, v2Mutation)
  const retry = mutation.variables ? () => mutation.mutate(mutation.variables!) : undefined

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
      <DriverLapExplainForm
        season={season}
        round={round}
        idPrefix="legality-explain"
        heading="Explain a legality check"
        description={
          live
            ? 'Choose a driver to trace fully_legal_lap/2 at the current live lap.'
            : 'Choose a driver and lap to trace fully_legal_lap/2 through the Prolog proof tree.'
        }
        submitLabel="Explain legality"
        headingIcon={<Scale className="size-4" aria-hidden />}
        submitIcon={<Scale aria-hidden />}
        onSubmit={mutation.mutate}
        isSubmitting={mutation.isPending}
        live={live}
        liveLap={liveLap}
      />

      <section
        aria-labelledby="legality-result-heading"
        aria-live="polite"
        className="flex flex-col gap-6"
      >
        <h2 id="legality-result-heading" className="sr-only">
          Legality explanation result
        </h2>

        {mutation.isPending ? (
          <ExplanationLoading message="Tracing the legality proof…" />
        ) : mutation.isError ? (
          <ExplanationError
            message={
              mutation.error instanceof Error
                ? mutation.error.message
                : 'The legality explanation could not be completed.'
            }
            onRetry={retry}
          />
        ) : mutation.isSuccess && mutation.data ? (
          mutation.data.proofTree ? (
            <>
              <LegalitySummary
                goal={proofNodeBoundGoal(mutation.data.proofTree)}
                variables={mutation.variables!}
                season={season}
              />
              <ProofTreePanel
                key={`${version}-${mutation.variables!.driver}-${mutation.variables!.lap}`}
                tree={mutation.data.proofTree}
                label="Legality proof tree"
                filename="legality-proof.md"
              />
            </>
          ) : (
            <ExplanationNoProof
              reason={mutation.data.reason}
              noProofDescription="The engine could not prove a fully legal lap for this driver and lap. No proof tree was produced."
            />
          )
        ) : (
          <ExplanationEmpty
            icon={<Scale className="size-8 text-muted-foreground" aria-hidden />}
            title="No explanation yet"
            description="Submit a driver and lap to see the proof tree behind the legality decision."
          />
        )}
      </section>
    </div>
  )
}
