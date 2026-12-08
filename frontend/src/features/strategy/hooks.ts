import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useScenario } from '@/app/use-scenario'
import { fetchJson } from '@/shared/api/client'
import type { Scenario } from '@/shared/scenario'

const compoundSchema = z.enum(['soft', 'medium', 'hard'])

const strategySchema = z.object({
  strategy: z.array(compoundSchema).min(1).max(3),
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
  strategy: z.array(compoundSchema).min(1).max(3),
  time: z.number().nonnegative(),
})

export type Compound = z.infer<typeof compoundSchema>
export type Strategy = z.infer<typeof strategySchema>
export type LegalStrategiesResponse = z.infer<typeof legalStrategiesResponseSchema>
export type StrategyEvaluation = z.infer<typeof evaluationSchema>
export type BestStrategy = z.infer<typeof bestStrategySchema>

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
}

export function useLegalStrategies(
  driver: string,
  page: number,
  pageSize: number,
  season: number,
  round: number,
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
    enabled: Boolean(driver),
    placeholderData: keepPreviousData,
  })
}

export function useEvaluateStrategy(season: number, round: number) {
  const { scenario } = useScenario()

  return useMutation({
    mutationFn: async (strategy: Compound[]) =>
      evaluationSchema.parse(
        await fetchJson<unknown>('/api/v1/strategy/evaluate', {
          method: 'POST',
          body: JSON.stringify({ strategy }),
          scenario,
          season,
          round,
        }),
      ),
  })
}

export function useBestStrategy(driver: string, season: number, round: number) {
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
    enabled: Boolean(driver),
  })
}
