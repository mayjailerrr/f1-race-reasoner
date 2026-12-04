import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from '@/shared/api/client'
import { penaltyCodeFromGoal } from './format'

export const explainPenaltyFormSchema = z.object({
  driver: z.string().trim().min(1, 'Select a driver.'),
  lap: z.coerce
    .number({ error: 'Enter a lap number.' })
    .int('Lap must be a whole number.')
    .min(1, 'Lap must be at least 1.'),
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

const explainPenaltyResponseSchema = z.object({
  proofTree: proofNodeSchema.nullable(),
  reason: reasonSchema.optional(),
})

export type ExplainPenaltyFormInput = z.input<typeof explainPenaltyFormSchema>
export type ExplainPenaltyFormValues = z.output<typeof explainPenaltyFormSchema>
export type ExplainReason = z.infer<typeof reasonSchema>
export type PenaltyExplanation = {
  proofTree: ProofNode | null
  reason: ExplainReason | null
  penalty: string | null
}

export function useExplainPenalty() {
  return useMutation({
    mutationFn: async (input: ExplainPenaltyFormValues): Promise<PenaltyExplanation> => {
      const response = explainPenaltyResponseSchema.parse(
        await fetchJson<unknown>('/api/v1/explain/penalty', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      )

      return {
        proofTree: response.proofTree,
        reason: response.reason ?? null,
        penalty: response.proofTree ? penaltyCodeFromGoal(response.proofTree.goal) : null,
      }
    },
  })
}
