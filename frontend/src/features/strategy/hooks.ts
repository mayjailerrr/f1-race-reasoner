import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useScenario } from '@/app/use-scenario'
import { fetchJson, type ApiScenario } from '@/shared/api/client'
import { COMPOUND_IDS, RESPONSE_COMPOUND_IDS } from '@/shared/f1/compounds'
import type { Scenario } from '@/shared/scenario'

const responseCompoundSchema = z.enum(RESPONSE_COMPOUND_IDS)

const strategySchema = z.object({
  strategy: z.array(responseCompoundSchema).min(1).max(3),
  pitStops: z.number().int().nonnegative(),
  totalTime: z.number().nonnegative(),
})

const legalStrategiesResponseSchema = z.object({
  strategies: z.array(strategySchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
})

const evaluationSchema = z.object({
  totalTime: z.number().nonnegative(),
  pitStops: z.number().int().nonnegative(),
})

const bestStrategySchema = z.object({
  strategy: z.array(responseCompoundSchema).min(1).max(3),
  time: z.number().nonnegative(),
})

export type Compound = (typeof COMPOUND_IDS)[number]
export type ResponseCompound = z.infer<typeof responseCompoundSchema>
export type Strategy = z.infer<typeof strategySchema>
export type LegalStrategiesResponse = z.infer<typeof legalStrategiesResponseSchema>
export type StrategyEvaluation = z.infer<typeof evaluationSchema>
export type BestStrategy = z.infer<typeof bestStrategySchema>

type QueryToggle = {
  enabled?: boolean
}

export const strategyKeys = {
  all: (season: number, round: number, scenario: Scenario) =>
    ['strategies', season, round, scenario] as const,
  legal: (
    driver: string,
    page: number,
    pageSize: number,
    season: number,
    round: number,
    scenario: Scenario,
  ) => ['strategies', season, round, scenario, 'legal', driver, page, pageSize] as const,
  best: (driver: string, season: number, round: number, scenario: Scenario) =>
    ['strategies', season, round, scenario, 'best', driver] as const,
  liveLegal: (
    driver: string,
    lap: number,
    page: number,
    pageSize: number,
    season: number,
    round: number,
  ) => ['strategies', season, round, 'live', 'legal-live', driver, lap, page, pageSize] as const,
  liveBest: (driver: string, lap: number, season: number, round: number) =>
    ['strategies', season, round, 'live', 'best-live', driver, lap] as const,
}

export function useLegalStrategies(
  driver: string,
  page: number,
  pageSize: number,
  season: number,
  round: number,
  options: QueryToggle = {},
) {
  const { scenario } = useScenario()

  return useQuery({
    queryKey: strategyKeys.legal(driver, page, pageSize, season, round, scenario),
    queryFn: async () =>
      legalStrategiesResponseSchema.parse(
        await fetchJson<unknown>('/api/v1/strategy/legal', {
          method: 'POST',
          body: JSON.stringify({ driver, page, pageSize }),
          scenario,
          season,
          round,
        }),
      ),
    enabled: Boolean(driver) && (options.enabled ?? true),
    placeholderData: keepPreviousData,
  })
}

export function useLegalStrategiesLive(
  driver: string,
  lap: number | null,
  page: number,
  pageSize: number,
  season: number,
  round: number,
  options: QueryToggle = {},
) {
  return useQuery({
    queryKey: strategyKeys.liveLegal(driver, lap ?? 0, page, pageSize, season, round),
    queryFn: async () =>
      legalStrategiesResponseSchema.parse(
        await fetchJson<unknown>('/api/v1/strategy/legal-live', {
          method: 'POST',
          body: JSON.stringify({ driver, lap, page, pageSize }),
          scenario: 'live',
          season,
          round,
        }),
      ),
    enabled: Boolean(driver) && lap !== null && (options.enabled ?? true),
    placeholderData: keepPreviousData,
  })
}

export function useEvaluateStrategy(season: number, round: number, scenarioOverride?: ApiScenario) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useMutation({
    mutationFn: async (strategy: Compound[]) =>
      evaluationSchema.parse(
        await fetchJson<unknown>('/api/v1/strategy/evaluate', {
          method: 'POST',
          body: JSON.stringify({ strategy }),
          scenario: activeScenario,
          season,
          round,
        }),
      ),
  })
}

export function useBestStrategy(
  driver: string,
  season: number,
  round: number,
  options: QueryToggle = {},
) {
  const { scenario } = useScenario()

  return useQuery({
    queryKey: strategyKeys.best(driver, season, round, scenario),
    queryFn: async () =>
      bestStrategySchema.parse(
        await fetchJson<unknown>('/api/v1/strategy/best', {
          method: 'POST',
          body: JSON.stringify({ driver }),
          scenario,
          season,
          round,
        }),
      ),
    enabled: Boolean(driver) && (options.enabled ?? true),
  })
}

export function useBestStrategyLive(
  driver: string,
  lap: number | null,
  season: number,
  round: number,
  options: QueryToggle = {},
) {
  return useQuery({
    queryKey: strategyKeys.liveBest(driver, lap ?? 0, season, round),
    queryFn: async () =>
      bestStrategySchema.parse(
        await fetchJson<unknown>('/api/v1/strategy/best-live', {
          method: 'POST',
          body: JSON.stringify({ driver, lap }),
          scenario: 'live',
          season,
          round,
        }),
      ),
    enabled: Boolean(driver) && lap !== null && (options.enabled ?? true),
  })
}
