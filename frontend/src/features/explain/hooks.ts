import { useMutation, type UseMutationResult } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { z } from 'zod'

import { useScenario } from '@/app/use-scenario'
import { fetchJson, type ApiScenario } from '@/shared/api/client'
import { COMPOUND_IDS } from '@/shared/f1/compounds'
import { penaltyCodeFromGoal } from './format'
import {
  explainReasonSchema,
  proofNodeBoundGoal,
  proofNodeSchema,
  proofNodeV2Schema,
  type ExplainReason,
  type ProofTreeNode,
  type ProofVersion,
} from './proofNode'

export const explainDriverLapFormSchema = z.object({
  driver: z.string().trim().min(1, 'Select a driver.'),
  lap: z.coerce
    .number({ error: 'Enter a lap number.' })
    .int('Lap must be a whole number.')
    .min(1, 'Lap must be at least 1.'),
})

export const explainPenaltyFormSchema = explainDriverLapFormSchema

const compoundSchema = z.enum(COMPOUND_IDS)

export const explainStrategyFormSchema = z
  .object({
    driver: z.string().trim().min(1, 'Select a driver.'),
    stint1: compoundSchema,
    stint2: compoundSchema,
    stint3: z.union([compoundSchema, z.literal('')]).optional(),
  })
  .superRefine((values, context) => {
    const chosen = [values.stint1, values.stint2, values.stint3].filter(Boolean)
    if (new Set(chosen).size < 2) {
      context.addIssue({
        code: 'custom',
        message: 'Choose at least two different compounds.',
        path: ['stint2'],
      })
    }
  })

const explainProofResponseSchema = z.object({
  proofTree: proofNodeSchema.nullable(),
  reason: explainReasonSchema.optional(),
})

const explainProofV2ResponseSchema = z.union([
  proofNodeV2Schema,
  z.object({
    proofTree: z.null(),
    reason: explainReasonSchema,
  }),
])

export type ExplainDriverLapFormInput = z.input<typeof explainDriverLapFormSchema>
export type ExplainDriverLapFormValues = z.output<typeof explainDriverLapFormSchema>
export type ExplainPenaltyFormInput = ExplainDriverLapFormInput
export type ExplainPenaltyFormValues = ExplainDriverLapFormValues
export type ExplainStrategyFormInput = z.input<typeof explainStrategyFormSchema>
export type ExplainStrategyFormValues = z.output<typeof explainStrategyFormSchema>
export type Compound = z.infer<typeof compoundSchema>
export type Explanation = {
  proofTree: ProofTreeNode | null
  reason: ExplainReason | null
}
export type LegalityExplanation = Explanation
export type StrategyExplanation = Explanation
export type PenaltyExplanation = Explanation & {
  penalty: string | null
}

export function strategyFromForm(values: ExplainStrategyFormValues): Compound[] {
  return [values.stint1, values.stint2, values.stint3].filter((compound): compound is Compound =>
    Boolean(compound),
  )
}

async function requestExplanation(
  path: string,
  body: unknown,
  scenario: ApiScenario,
  season: number,
  round: number,
): Promise<Explanation> {
  const response = explainProofResponseSchema.parse(
    await fetchJson<unknown>(path, {
      method: 'POST',
      body: JSON.stringify(body),
      scenario,
      season,
      round,
    }),
  )

  return {
    proofTree: response.proofTree,
    reason: response.reason ?? null,
  }
}

async function requestExplanationV2(
  path: string,
  body: unknown,
  scenario: ApiScenario,
  season: number,
  round: number,
): Promise<Explanation> {
  const response = explainProofV2ResponseSchema.parse(
    await fetchJson<unknown>(path, {
      method: 'POST',
      body: JSON.stringify(body),
      scenario,
      season,
      round,
    }),
  )

  if ('originalGoal' in response) {
    return {
      proofTree: response,
      reason: null,
    }
  }

  return {
    proofTree: null,
    reason: response.reason,
  }
}

function withPenaltyCode(explanation: Explanation): PenaltyExplanation {
  return {
    ...explanation,
    penalty: explanation.proofTree
      ? penaltyCodeFromGoal(proofNodeBoundGoal(explanation.proofTree))
      : null,
  }
}

export function useExplainLegality(season: number, round: number, scenarioOverride?: ApiScenario) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useMutation({
    mutationFn: (input: ExplainDriverLapFormValues) =>
      requestExplanation('/api/v1/explain/legality', input, activeScenario, season, round),
  })
}

export function useExplainPenalty(season: number, round: number) {
  const { scenario } = useScenario()

  return useMutation({
    mutationFn: async (input: ExplainDriverLapFormValues): Promise<PenaltyExplanation> =>
      withPenaltyCode(
        await requestExplanation('/api/v1/explain/penalty', input, scenario, season, round),
      ),
  })
}

export function useExplainPenaltyLive(season: number, round: number, currentLap: number | null) {
  return useMutation({
    mutationFn: async (input: ExplainDriverLapFormValues): Promise<PenaltyExplanation> =>
      withPenaltyCode(
        await requestExplanation(
          '/api/v1/explain/penalty-live',
          { driver: input.driver, lap: currentLap ?? input.lap },
          'live',
          season,
          round,
        ),
      ),
  })
}

export function useExplainStrategy(season: number, round: number) {
  const { scenario } = useScenario()

  return useMutation({
    mutationFn: (input: ExplainStrategyFormValues) =>
      requestExplanation(
        '/api/v1/explain/strategy',
        {
          driver: input.driver,
          strategy: strategyFromForm(input),
        },
        scenario,
        season,
        round,
      ),
  })
}

export function useVersionedMutation<TData, TError, TVariables, TContext>(
  version: ProofVersion,
  v1Mutation: UseMutationResult<TData, TError, TVariables, TContext>,
  v2Mutation: UseMutationResult<TData, TError, TVariables, TContext>,
) {
  const mutation = version === 'v2' ? v2Mutation : v1Mutation
  const previousVersion = useRef(version)

  useEffect(() => {
    if (previousVersion.current === version) {
      return
    }

    previousVersion.current = version
    const source = version === 'v2' ? v1Mutation : v2Mutation
    if (source.variables) {
      mutation.mutate(source.variables)
    }
  }, [version, mutation, v1Mutation, v2Mutation])

  return mutation
}

export function useExplainLegalityV2(
  season: number,
  round: number,
  scenarioOverride?: ApiScenario,
) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useMutation({
    mutationFn: (input: ExplainDriverLapFormValues) =>
      requestExplanationV2('/api/v1/explain/v2/legality', input, activeScenario, season, round),
  })
}

export function useExplainPenaltyV2(season: number, round: number, scenarioOverride?: ApiScenario) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useMutation({
    mutationFn: async (input: ExplainDriverLapFormValues): Promise<PenaltyExplanation> =>
      withPenaltyCode(
        await requestExplanationV2(
          '/api/v1/explain/v2/penalty',
          input,
          activeScenario,
          season,
          round,
        ),
      ),
  })
}

export function useExplainStrategyV2(season: number, round: number) {
  const { scenario } = useScenario()

  return useMutation({
    mutationFn: (input: ExplainStrategyFormValues) =>
      requestExplanationV2(
        '/api/v1/explain/v2/strategy',
        {
          driver: input.driver,
          strategy: strategyFromForm(input),
        },
        scenario,
        season,
        round,
      ),
  })
}

export type {
  ExplainReason,
  NegationReason,
  ProofKind,
  ProofNode,
  ProofNodeV2,
  ProofNodeV2Kind,
  ProofTreeNode,
} from './proofNode'
