import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'

import { useScenario } from '@/app/use-scenario'
import { fetchJson } from '@/shared/api/client'

export const legalityFormSchema = z.object({
  driver: z.string().trim().min(1, 'Select a driver.'),
  lap: z.coerce
    .number({ error: 'Enter a lap number.' })
    .int('Lap must be a whole number.')
    .min(1, 'Lap must be at least 1.')
    .max(15, 'Lap must be 15 or less.'),
})

const violationSchema = z.object({
  type: z.string(),
  victim: z.string().optional(),
})

const legalityResponseSchema = z.object({
  legal: z.boolean(),
  violations: z.array(violationSchema),
})

export type LegalityFormInput = z.input<typeof legalityFormSchema>
export type LegalityFormValues = z.output<typeof legalityFormSchema>
export type LegalityViolation = z.infer<typeof violationSchema>
export type LegalityResponse = z.infer<typeof legalityResponseSchema>

export function useCheckLegality() {
  const { scenario } = useScenario()

  return useMutation({
    mutationFn: async (input: LegalityFormValues) =>
      legalityResponseSchema.parse(
        await fetchJson<unknown>('/api/v1/legality/check', {
          method: 'POST',
          body: JSON.stringify(input),
          scenario,
        }),
      ),
  })
}
