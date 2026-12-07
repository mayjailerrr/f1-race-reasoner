import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from '@/shared/api/client'

const calendarRaceSchema = z.object({
  round: z.number().int().positive(),
  sessionKey: z.number().int(),
  meetingKey: z.number().int().nullable(),
  year: z.number().int().nullable(),
  sessionName: z.string().nullable(),
  countryName: z.string().nullable(),
  location: z.string().nullable(),
  circuitShortName: z.string().nullable(),
  dateStart: z.string().nullable(),
  dateEnd: z.string().nullable(),
  isCancelled: z.boolean().nullable(),
})

const calendarResponseSchema = z.object({
  season: z.number().int().nullable(),
  races: z.array(calendarRaceSchema),
})

export type CalendarRace = z.infer<typeof calendarRaceSchema>
export type CalendarResponse = z.infer<typeof calendarResponseSchema>

export function useCalendar() {
  return useQuery({
    queryKey: ['live', 'calendar'],
    queryFn: async () =>
      calendarResponseSchema.parse(await fetchJson<unknown>('/api/v1/live/calendar')),
  })
}
