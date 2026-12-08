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

export function useStandings(type: StandingsType, season: number | null, round: number | null) {
  return useQuery({
    queryKey: ['standings', type, season, round],
    queryFn: async () => {
      const endpoint = type === 'driver' ? 'drivers' : 'constructors'
      const year = season ?? ''
      const roundQuery = round ?? ''
      const response = await fetchJson<unknown>(
        `/api/v1/standings/${endpoint}?year=${year}&round=${roundQuery}`,
      )

      return standingsResponseSchema.parse(response)
    },
    enabled: season !== null && round !== null,
  })
}
