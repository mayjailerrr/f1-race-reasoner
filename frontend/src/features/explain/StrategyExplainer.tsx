import { Info, GitBranch } from 'lucide-react'

import { RULES_SECTION_4_URL } from '@/shared/config/links'
import { DriverAvatar } from '@/shared/f1/DriverAvatar'
import {
  ExplanationEmpty,
  ExplanationError,
  ExplanationLoading,
  ExplanationNoProof,
} from './ExplanationStates'
import { ProofTreePanel } from './ProofTreePanel'
import { StrategyExplainForm } from './StrategyExplainForm'
import { driverName, strategyLabel } from './format'
import {
  strategyFromForm,
  useExplainStrategy,
  useExplainStrategyV2,
  useVersionedMutation,
  type ExplainStrategyFormValues,
} from './hooks'
import { proofNodeBoundGoal, type ProofVersion } from './proofNode'

function StrategySummary({
  goal,
  variables,
  season,
}: {
  goal: string
  variables: ExplainStrategyFormValues
  season: number
}) {
  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sky-600/10 text-sky-700 dark:text-sky-400">
          <GitBranch className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Strategy query
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">
            {strategyLabel(strategyFromForm(variables))}
          </h2>
          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <DriverAvatar driver={variables.driver} season={season} size="sm" />
            <span>{driverName(variables.driver)}</span>
          </div>
          <code className="mt-2 inline-block break-all rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
            {goal}
          </code>
        </div>
      </div>
    </div>
  )
}

export function StrategyExplainer({
  version = 'v1',
  season,
  round,
}: {
  version?: ProofVersion
  season: number
  round: number
}) {
  const v1Mutation = useExplainStrategy(season, round)
  const v2Mutation = useExplainStrategyV2(season, round)
  const mutation = useVersionedMutation(version, v1Mutation, v2Mutation)
  const retry = mutation.variables ? () => mutation.mutate(mutation.variables!) : undefined

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
      <div className="flex flex-col gap-4">
        <StrategyExplainForm
          season={season}
          round={round}
          onSubmit={mutation.mutate}
          isSubmitting={mutation.isPending}
        />

        <p className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            This tab explains <code className="font-mono">legal_strategy/2</code>. The private
            helper <code className="font-mono">strategy_time/3</code> stays opaque, while{' '}
            <code className="font-mono">best_strategy/3</code> is explainable through{' '}
            <code className="font-mono">POST /api/v1/explain/best-strategy</code>; its proof tree
            exposes the enumerated candidates as a collapsible{' '}
            <code className="font-mono">findall</code> node. See{' '}
            <a
              href={RULES_SECTION_4_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-foreground underline underline-offset-2 hover:text-red-700 dark:hover:text-red-400"
            >
              docs/rules.md §4
            </a>
            .
          </span>
        </p>
      </div>

      <section
        aria-labelledby="strategy-result-heading"
        aria-live="polite"
        className="flex flex-col gap-6"
      >
        <h2 id="strategy-result-heading" className="sr-only">
          Strategy explanation result
        </h2>

        {mutation.isPending ? (
          <ExplanationLoading message="Tracing the strategy proof…" />
        ) : mutation.isError ? (
          <ExplanationError
            message={
              mutation.error instanceof Error
                ? mutation.error.message
                : 'The strategy explanation could not be completed.'
            }
            onRetry={retry}
          />
        ) : mutation.isSuccess && mutation.data ? (
          mutation.data.proofTree ? (
            <>
              <StrategySummary
                goal={proofNodeBoundGoal(mutation.data.proofTree)}
                variables={mutation.variables!}
                season={season}
              />
              <ProofTreePanel
                key={`${version}-${mutation.variables!.driver}-${strategyFromForm(mutation.variables!).join('>')}`}
                tree={mutation.data.proofTree}
                label="Strategy proof tree"
                filename="strategy-proof.md"
              />
            </>
          ) : (
            <ExplanationNoProof
              reason={mutation.data.reason}
              noProofDescription="The engine could not prove this legal strategy. No proof tree was produced."
            />
          )
        ) : (
          <ExplanationEmpty
            icon={<GitBranch className="size-8 text-muted-foreground" aria-hidden />}
            title="No explanation yet"
            description="Submit a driver and strategy to see the proof tree behind the legality of the stint sequence."
          />
        )}
      </section>
    </div>
  )
}
