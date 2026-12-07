import { useQuery } from '@tanstack/react-query'

import {
  raceDetailSchema,
  seasonsSchema,
  useSeasonCalendar,
  type RaceDetail,
  type RaceSummary,
  type SeasonCalendar,
  type SeasonsResponse,
} from '@/shared/api/catalogue'
import { fetchJson } from '@/shared/api/client'

export type { RaceDetail, RaceSummary, SeasonCalendar, SeasonsResponse }

export function useSeasons() {
  return useQuery({
    queryKey: ['catalogue', 'seasons'],
    queryFn: async () => seasonsSchema.parse(await fetchJson<unknown>('/api/v1/seasons')),
  })
}

export function useCalendar(year: number | null) {
  return useSeasonCalendar(year)
}

export function useRace(year: number | null, round: number | null) {
  return useQuery({
    queryKey: ['catalogue', 'race', year, round],
    queryFn: async () =>
      raceDetailSchema.parse(await fetchJson<unknown>(`/api/v1/races/${year}/${round}`)),
    enabled: year !== null && round !== null,
  })
}
