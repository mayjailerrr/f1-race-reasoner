import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { z } from 'zod'

import {
  explainReasonSchema,
  proofNodeV2Schema,
  type ExplainReason,
  type ProofTreeNode,
} from '@/features/explain/proofNode'
import { ApiError, fetchJson } from '@/shared/api/client'
import { normalizeWeatherCondition } from '@/shared/f1/weather'
import {
  sessionSchema,
  timingRowSchema,
  type LivePenalty,
  type LiveSession,
  type LiveTimingRow,
} from './useLiveStream'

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

async function fetchCurrentLiveSession(season: number, round: number): Promise<LiveSession | null> {
  try {
    return sessionSchema.parse(
      await fetchJson<unknown>('/api/v1/live/sessions/current', { season, round }),
    )
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null
    }

    throw error
  }
}

export function useCurrentLiveSession(season: number, round: number) {
  return useQuery({
    queryKey: ['live', 'current-session', season, round],
    queryFn: () => fetchCurrentLiveSession(season, round),
    retry: false,
    staleTime: 10_000,
  })
}

const liveWeatherSchema = z.object({
  lap: z.number().int().nonnegative(),
  condition: z.string().transform(normalizeWeatherCondition),
})

const liveTimingSchema = z.object({
  session: sessionSchema,
  weather: liveWeatherSchema.optional(),
  timing: z.array(timingRowSchema),
})

export type LiveWeather = z.infer<typeof liveWeatherSchema>

const EMPTY_TIMING: LiveTimingRow[] = []

async function fetchLiveTiming(season: number, round: number) {
  return liveTimingSchema.parse(await fetchJson<unknown>('/api/v1/live/timing', { season, round }))
}

export function currentLapFromTiming(rows: LiveTimingRow[]): number | null {
  let currentLap = 0

  for (const row of rows) {
    currentLap = Math.max(currentLap, row.laps ?? 0, row.lastLap ?? 0)
  }

  return currentLap > 0 ? currentLap : null
}

export function useLiveSession(season: number, round: number) {
  const sessionQuery = useCurrentLiveSession(season, round)
  const session = sessionQuery.data ?? null
  const timingQuery = useQuery({
    queryKey: ['live', 'timing', season, round],
    queryFn: () => fetchLiveTiming(season, round),
    enabled: Boolean(session),
    retry: false,
    staleTime: 1_000,
    refetchInterval: 3_000,
  })
  const timing = timingQuery.data?.timing
  const currentLap = useMemo(() => currentLapFromTiming(timing ?? EMPTY_TIMING), [timing])
  const isLive =
    Boolean(session) && !(timingQuery.error instanceof ApiError && timingQuery.error.status === 404)

  return {
    session,
    sessionQuery,
    timing: timing ?? EMPTY_TIMING,
    timingQuery,
    weather: timingQuery.data?.weather ?? null,
    currentLap,
    isLive,
    isResolved: !sessionQuery.isPending,
  }
}

async function fetchLivePenaltyExplanation(
  penalty: LivePenalty,
  season: number,
  round: number,
): Promise<LivePenaltyExplanation> {
  const response = livePenaltyExplanationSchema.parse(
    await fetchJson<unknown>('/api/v1/explain/v2/penalty', {
      method: 'POST',
      body: JSON.stringify({ driver: penalty.driver, lap: penalty.lap }),
      scenario: 'live',
      season,
      round,
    }),
  )

  if ('originalGoal' in response) {
    return { proofTree: response, reason: null }
  }

  return { proofTree: null, reason: response.reason }
}

export function useLivePenaltyExplanation(
  penalty: LivePenalty | null,
  season: number,
  round: number,
) {
  return useQuery({
    queryKey: [
      'live',
      'penalty-explanation',
      season,
      round,
      penalty?.event.cursor ?? null,
      penalty?.penalty ?? null,
    ],
    queryFn: () => fetchLivePenaltyExplanation(penalty!, season, round),
    enabled: Boolean(penalty),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
}

export const replayControlSchema = z.object({
  state: z.enum(['playing', 'paused']),
  speed: z.number().min(0.1).max(1000),
})

export type ReplayControl = z.infer<typeof replayControlSchema>

export type ReplayControlAction =
  { action: 'play' } | { action: 'pause' } | { action: 'setSpeed'; speed: number }

const REPLAY_CONTROL_QUERY_KEY = ['live', 'control'] as const

async function fetchReplayControl(): Promise<ReplayControl> {
  return replayControlSchema.parse(await fetchJson<unknown>('/api/v1/live/control'))
}

export function useReplayControl() {
  return useQuery({
    queryKey: REPLAY_CONTROL_QUERY_KEY,
    queryFn: fetchReplayControl,
    staleTime: 30_000,
    retry: false,
  })
}

export function useSetReplayControl() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (action: ReplayControlAction) =>
      replayControlSchema.parse(
        await fetchJson<unknown>('/api/v1/live/control', {
          method: 'POST',
          body: JSON.stringify(action),
        }),
      ),
    onSuccess: (control) => {
      queryClient.setQueryData(REPLAY_CONTROL_QUERY_KEY, control)
    },
  })
}
