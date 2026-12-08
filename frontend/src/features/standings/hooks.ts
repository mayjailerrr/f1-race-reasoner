import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from '@/shared/api/client'

const podiumCountSchema = z.number().int().nonnegative().nullable().optional()

const driverStandingSchema = z.object({
  position: z.number().int().positive(),
  driver: z.string().nullable(),
  driverNumber: z.number().int().nullable(),
  team: z.string().nullable(),
  points: z.number().nonnegative(),
  wins: z.number().int().nonnegative(),
  podiums: podiumCountSchema,
})

const constructorStandingSchema = z.object({
  position: z.number().int().positive(),
  team: z.string().nullable(),
  points: z.number().nonnegative(),
  wins: z.number().int().nonnegative(),
  podiums: podiumCountSchema,
})

const driverStandingsResponseSchema = z.object({
  season: z.number().int().nullable(),
  round: z.number().int().positive(),
  type: z.literal('driver'),
  standings: z.array(driverStandingSchema),
})

const constructorStandingsResponseSchema = z.object({
  season: z.number().int().nullable(),
  round: z.number().int().positive(),
  type: z.literal('constructor'),
  standings: z.array(constructorStandingSchema),
})

const standingsResponseSchema = z.discriminatedUnion('type', [
  driverStandingsResponseSchema,
  constructorStandingsResponseSchema,
])

export type StandingsType = 'driver' | 'constructor'
export type DriverStanding = z.infer<typeof driverStandingSchema>
export type ConstructorStanding = z.infer<typeof constructorStandingSchema>
export type StandingsResponse = z.infer<typeof standingsResponseSchema>

export const standingsKeys = {
  round: (type: StandingsType, season: number, round: number) =>
    ['standings', type, season, round] as const,
  evolution: (type: StandingsType, season: number, lastRound: number) =>
    ['standings', 'evolution', type, season, lastRound] as const,
}

export async function fetchStandings(
  type: StandingsType,
  season: number,
  round: number,
): Promise<StandingsResponse> {
  const endpoint = type === 'driver' ? 'drivers' : 'constructors'
  const response = await fetchJson<unknown>(
    `/api/v1/standings/${endpoint}?year=${season}&round=${round}`,
  )

  return standingsResponseSchema.parse(response)
}

export async function fetchStandingsHistory(
  type: StandingsType,
  season: number,
  lastRound: number,
): Promise<StandingsResponse[]> {
  const rounds = Array.from({ length: Math.max(lastRound, 0) }, (_, index) => index + 1)

  return Promise.all(rounds.map((round) => fetchStandings(type, season, round)))
}

export function useStandings(type: StandingsType, season: number | null, round: number | null) {
  return useQuery({
    queryKey: standingsKeys.round(type, season ?? 0, round ?? 0),
    queryFn: () => fetchStandings(type, season ?? 0, round ?? 0),
    enabled: season !== null && round !== null,
  })
}
