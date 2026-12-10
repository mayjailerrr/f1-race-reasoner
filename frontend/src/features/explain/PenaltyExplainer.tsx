import { GitBranch } from 'lucide-react'

import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import { DriverLapExplainForm } from './DriverLapExplainForm'
import {
  ExplanationEmpty,
  ExplanationError,
  ExplanationLoading,
  ExplanationNoProof,
} from './ExplanationStates'
import { ProofTreePanel } from './ProofTreePanel'
import { driverName, penaltyLabel } from './format'
import {
  useExplainPenalty,
  useExplainPenaltyLive,
  useExplainPenaltyV2,
  useVersionedMutation,
  type ExplainDriverLapFormValues,
  type PenaltyExplanation,
} from './hooks'
import type { ProofVersion } from './proofNode'

function ResultSummary({
  data,
  variables,
  season,
}: {
  data: PenaltyExplanation
  variables: ExplainDriverLapFormValues
  season: number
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
            <DriverAvatar driver={variables.driver} season={season} size="sm" />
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

export function PenaltyExplainer({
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
  const v1Offline = useExplainPenalty(season, round)
  const v1Live = useExplainPenaltyLive(season, round, liveLap)
  const v2Offline = useExplainPenaltyV2(season, round)
  const v2Live = useExplainPenaltyV2(season, round, 'live')
  const v1Mutation = live ? v1Live : v1Offline
  const v2Mutation = live ? v2Live : v2Offline
  const mutation = useVersionedMutation(version, v1Mutation, v2Mutation)
  const retry = mutation.variables ? () => mutation.mutate(mutation.variables!) : undefined

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
      <DriverLapExplainForm
        season={season}
        round={round}
        idPrefix="penalty-explain"
        heading="Explain a penalty"
        description={
          live
            ? 'Choose a driver to trace the penalty decision at the current live lap.'
            : 'Choose a driver and lap to trace the penalty decision through the Prolog proof tree.'
        }
        submitLabel="Explain penalty"
        headingIcon={<GitBranch className="size-4" aria-hidden />}
        submitIcon={<GitBranch aria-hidden />}
        onSubmit={mutation.mutate}
        isSubmitting={mutation.isPending}
        live={live}
        liveLap={liveLap}
      />

      <section
        aria-labelledby="penalty-result-heading"
        aria-live="polite"
        className="flex flex-col gap-6"
      >
        <h2 id="penalty-result-heading" className="sr-only">
          Penalty explanation result
        </h2>

        {mutation.isPending ? (
          <ExplanationLoading message="Building the proof tree…" />
        ) : mutation.isError ? (
          <ExplanationError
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
              <ResultSummary data={mutation.data} variables={mutation.variables!} season={season} />
              <ProofTreePanel
                key={`${version}-${mutation.variables!.driver}-${mutation.variables!.lap}`}
                tree={mutation.data.proofTree}
                label="Penalty proof tree"
                filename="penalty-proof.md"
              />
            </>
          ) : (
            <ExplanationNoProof
              reason={mutation.data.reason}
              noProofDescription="The engine could not derive a penalty for this driver and lap. No proof tree was produced."
            />
          )
        ) : (
          <ExplanationEmpty
            icon={<GitBranch className="size-8 text-muted-foreground" aria-hidden />}
            title="No explanation yet"
            description="Submit a driver and lap to see the applicable penalty and the proof tree behind it."
          />
        )}
      </section>
    </div>
  )
}
