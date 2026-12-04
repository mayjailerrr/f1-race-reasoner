import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from './client'

const healthSchema = z.object({
  status: z.literal('ok'),
})

export type HealthResponse = z.infer<typeof healthSchema>

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: async () => healthSchema.parse(await fetchJson<unknown>('/api/v1/health')),
  })
}
