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

export type RaceSummary = z.infer<typeof raceSummarySchema>
export type SeasonCalendar = z.infer<typeof seasonCalendarSchema>

export function useSeasonCalendar(season: number | null) {
  return useQuery({
    queryKey: ['catalogue', 'calendar', season],
    queryFn: async () =>
      seasonCalendarSchema.parse(await fetchJson<unknown>(`/api/v1/calendar/${season}`)),
    enabled: season !== null,
  })
}
