import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from './client'

const teamColorsSchema = z.object({
  primary: z.string().nullable(),
  secondary: z.string().nullable(),
})

const seasonTeamSchema = z.object({
  team: z.string(),
  name: z.string(),
  nationality: z.string().nullable(),
  colors: teamColorsSchema,
})

const seasonDriverSchema = z.object({
  driver: z.string(),
  name: z.string(),
  number: z.number().int().nullable(),
  code: z.string().nullable(),
  nationality: z.string().nullable(),
  team: z.string().nullable(),
})

const seasonTeamsResponseSchema = z.object({
  season: z.number().int().positive(),
  teams: z.array(seasonTeamSchema),
})

const seasonDriversResponseSchema = z.object({
  season: z.number().int().positive(),
  drivers: z.array(seasonDriverSchema),
})

export type SeasonTeam = z.infer<typeof seasonTeamSchema>
export type SeasonDriver = z.infer<typeof seasonDriverSchema>
export type SeasonTeamsResponse = z.infer<typeof seasonTeamsResponseSchema>
export type SeasonDriversResponse = z.infer<typeof seasonDriversResponseSchema>

export const rosterKeys = {
  teams: (season: number) => ['roster', 'teams', season] as const,
  drivers: (season: number) => ['roster', 'drivers', season] as const,
}

export async function fetchSeasonTeams(season: number): Promise<SeasonTeamsResponse> {
  return seasonTeamsResponseSchema.parse(
    await fetchJson<unknown>(`/api/v1/seasons/${season}/teams`),
  )
}

export async function fetchSeasonDrivers(season: number): Promise<SeasonDriversResponse> {
  return seasonDriversResponseSchema.parse(
    await fetchJson<unknown>(`/api/v1/seasons/${season}/drivers`),
  )
}

export function useTeams(year: number | null) {
  return useQuery({
    queryKey: rosterKeys.teams(year ?? 0),
    queryFn: () => fetchSeasonTeams(year ?? 0),
    enabled: year !== null,
  })
}

export function useDrivers(year: number | null) {
  return useQuery({
    queryKey: rosterKeys.drivers(year ?? 0),
    queryFn: () => fetchSeasonDrivers(year ?? 0),
    enabled: year !== null,
  })
}
