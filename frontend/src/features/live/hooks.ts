import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import {
  explainReasonSchema,
  proofNodeV2Schema,
  type ExplainReason,
  type ProofTreeNode,
} from '@/features/explain/proofNode'
import { ApiError, fetchJson } from '@/shared/api/client'
import { sessionSchema, type LivePenalty, type LiveSession } from './useLiveStream'

const livePenaltyExplanationSchema = z.union([
  proofNodeV2Schema,
  z.object({
    proofTree: z.null(),
    reason: explainReasonSchema,
  }),
])

export type LivePenaltyExplanation = {
  proofTree: ProofTreeNode | null
  reason: ExplainReason | null
}

async function fetchCurrentLiveSession(): Promise<LiveSession | null> {
  try {
    return sessionSchema.parse(await fetchJson<unknown>('/api/v1/live/sessions/current'))
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null
    }

    throw error
  }
}

export function useCurrentLiveSession() {
  return useQuery({
    queryKey: ['live', 'current-session'],
    queryFn: fetchCurrentLiveSession,
    retry: false,
    staleTime: 10_000,
  })
}

async function fetchLivePenaltyExplanation(penalty: LivePenalty): Promise<LivePenaltyExplanation> {
  const response = livePenaltyExplanationSchema.parse(
    await fetchJson<unknown>('/api/v1/explain/v2/penalty', {
      method: 'POST',
      body: JSON.stringify({ driver: penalty.driver, lap: penalty.lap }),
      scenario: 'live',
    }),
  )

  if ('originalGoal' in response) {
    return { proofTree: response, reason: null }
  }

  return { proofTree: null, reason: response.reason }
}

export function useLivePenaltyExplanation(penalty: LivePenalty | null) {
  return useQuery({
    queryKey: [
      'live',
      'penalty-explanation',
      penalty?.event.cursor ?? null,
      penalty?.penalty ?? null,
    ],
    queryFn: () => fetchLivePenaltyExplanation(penalty!),
    enabled: Boolean(penalty),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
}
