import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from '@/shared/api/client'

const driverStandingSchema = z.object({
  position: z.number().int().positive(),
  driver: z.string().nullable(),
  driverNumber: z.number().int().nullable(),
  team: z.string().nullable(),
  points: z.number().nonnegative(),
  wins: z.number().int().nonnegative(),
})

const constructorStandingSchema = z.object({
  position: z.number().int().positive(),
  team: z.string().nullable(),
  points: z.number().nonnegative(),
  wins: z.number().int().nonnegative(),
})

const driverStandingsResponseSchema = z.object({
  season: z.number().int().nullable(),
  type: z.literal('driver'),
  standings: z.array(driverStandingSchema),
})

const constructorStandingsResponseSchema = z.object({
  season: z.number().int().nullable(),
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

export function useStandings(type: StandingsType) {
  return useQuery({
    queryKey: ['live', 'standings', type],
    queryFn: async () =>
      standingsResponseSchema.parse(
        await fetchJson<unknown>(`/api/v1/live/standings?type=${type}`),
      ),
  })
}
