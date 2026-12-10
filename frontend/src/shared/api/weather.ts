import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { normalizeWeatherCondition, type WeatherTimelineEntry } from '@/shared/f1/weather'
import { fetchJson, type ApiScenario } from './client'

const weatherEntrySchema = z.object({
  lap: z.number().int().positive(),
  condition: z.string().transform(normalizeWeatherCondition),
})

export const weatherTimelineSchema = z.object({
  scenario: z.string(),
  weather: z.array(weatherEntrySchema),
})

export type WeatherTimeline = z.infer<typeof weatherTimelineSchema>
export type WeatherTimelineResponse = WeatherTimeline

type QueryToggle = {
  enabled?: boolean
}

export const weatherKeys = {
  timeline: (scenario: ApiScenario) => ['weather', scenario] as const,
}

export function useWeatherTimeline(scenario: ApiScenario, options: QueryToggle = {}) {
  return useQuery({
    queryKey: weatherKeys.timeline(scenario),
    queryFn: async () =>
      weatherTimelineSchema.parse(await fetchJson<unknown>('/api/v1/weather', { scenario })),
    enabled: options.enabled ?? true,
    staleTime: 60_000,
  })
}

export function weatherEntries(timeline: WeatherTimeline | undefined): WeatherTimelineEntry[] {
  return timeline?.weather ?? []
}
