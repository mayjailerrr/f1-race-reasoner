import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from '@/shared/api/client'
import { penaltyCodeFromGoal } from './format'

export const explainDriverLapFormSchema = z.object({
  driver: z.string().trim().min(1, 'Select a driver.'),
  lap: z.coerce
    .number({ error: 'Enter a lap number.' })
    .int('Lap must be a whole number.')
    .min(1, 'Lap must be at least 1.'),
})

export const explainPenaltyFormSchema = explainDriverLapFormSchema

const compoundSchema = z.enum(['soft', 'medium', 'hard'])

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

const proofKindSchema = z.enum(['fact', 'builtin', 'rule', 'conjunction', 'negation'])
const reasonSchema = z.enum(['no_proof', 'not_explainable'])

export type ProofKind = z.infer<typeof proofKindSchema>
export type ProofNode = {
  goal: string
  kind: ProofKind
  children: ProofNode[]
}

const proofNodeSchema: z.ZodType<ProofNode> = z.lazy(() =>
  z.object({
    goal: z.string(),
    kind: proofKindSchema,
    children: z.array(proofNodeSchema),
  }),
)

const explainProofResponseSchema = z.object({
  proofTree: proofNodeSchema.nullable(),
  reason: reasonSchema.optional(),
})

export type ExplainDriverLapFormInput = z.input<typeof explainDriverLapFormSchema>
export type ExplainDriverLapFormValues = z.output<typeof explainDriverLapFormSchema>
export type ExplainPenaltyFormInput = ExplainDriverLapFormInput
export type ExplainPenaltyFormValues = ExplainDriverLapFormValues
export type ExplainStrategyFormInput = z.input<typeof explainStrategyFormSchema>
export type ExplainStrategyFormValues = z.output<typeof explainStrategyFormSchema>
export type ExplainReason = z.infer<typeof reasonSchema>
export type Compound = z.infer<typeof compoundSchema>
export type Explanation = {
  proofTree: ProofNode | null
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

async function requestExplanation(path: string, body: unknown): Promise<Explanation> {
  const response = explainProofResponseSchema.parse(
    await fetchJson<unknown>(path, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  )

  return {
    proofTree: response.proofTree,
    reason: response.reason ?? null,
  }
}

export function useExplainLegality() {
  return useMutation({
    mutationFn: (input: ExplainDriverLapFormValues) =>
      requestExplanation('/api/v1/explain/legality', input),
  })
}

export function useExplainPenalty() {
  return useMutation({
    mutationFn: async (input: ExplainDriverLapFormValues): Promise<PenaltyExplanation> => {
      const explanation = await requestExplanation('/api/v1/explain/penalty', input)

      return {
        ...explanation,
        penalty: explanation.proofTree ? penaltyCodeFromGoal(explanation.proofTree.goal) : null,
      }
    },
  })
}

export function useExplainStrategy() {
  return useMutation({
    mutationFn: (input: ExplainStrategyFormValues) =>
      requestExplanation('/api/v1/explain/strategy', {
        driver: input.driver,
        strategy: strategyFromForm(input),
      }),
  })
}
