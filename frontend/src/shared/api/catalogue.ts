import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from './client'

export const raceSummarySchema = z.object({
  round: z.number().int().positive(),
  raceName: z.string(),
  circuit: z.string(),
  country: z.string(),
  date: z.string(),
  isSprint: z.boolean(),
})

export const seasonCalendarSchema = z.object({
  season: z.number().int().positive(),
  races: z.array(raceSummarySchema),
})

export const seasonsSchema = z.object({
  seasons: z.array(z.number().int().positive()),
})

export const raceSessionSchema = z.object({
  name: z.enum([
    'Practice 1',
    'Practice 2',
    'Practice 3',
    'Sprint Qualifying',
    'Sprint',
    'Qualifying',
    'Race',
  ]),
  date: z.string(),
  time: z.string().nullable(),
})

export const raceDetailSchema = raceSummarySchema.extend({
  sessions: z.array(raceSessionSchema),
})

export type RaceSummary = z.infer<typeof raceSummarySchema>
export type SeasonCalendar = z.infer<typeof seasonCalendarSchema>
export type SeasonsResponse = z.infer<typeof seasonsSchema>
export type RaceSession = z.infer<typeof raceSessionSchema>
export type RaceDetail = z.infer<typeof raceDetailSchema>

export function useSeasonCalendar(season: number | null) {
  return useQuery({
    queryKey: ['catalogue', 'calendar', season],
    queryFn: async () =>
      seasonCalendarSchema.parse(await fetchJson<unknown>(`/api/v1/calendar/${season}`)),
    enabled: season !== null,
  })
}
