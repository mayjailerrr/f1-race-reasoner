import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useScenario } from '@/app/use-scenario'
import { fetchJson, type ApiScenario } from '@/shared/api/client'
import { RESPONSE_COMPOUND_IDS } from '@/shared/f1/compounds'

const lapTimeSchema = z.object({
  lap: z.number().int().positive(),
  time: z.number().nonnegative(),
})

const pitStopSchema = z.object({
  lap: z.number().int().positive(),
  duration: z.number().nonnegative(),
})

const stintSchema = z.object({
  compound: z.enum(RESPONSE_COMPOUND_IDS),
  startLap: z.number().int().positive(),
  endLap: z.number().int().positive(),
})

const driverSummarySchema = z.object({
  driver: z.string(),
  team: z.string(),
  totalTime: z.number().nonnegative(),
})

const driverDetailSchema = driverSummarySchema.extend({
  laps: z.array(lapTimeSchema),
  stints: z.array(stintSchema),
  pitStops: z.array(pitStopSchema),
})

const driversResponseSchema = z.object({
  drivers: z.array(driverSummarySchema),
})

const driverLapsResponseSchema = z.object({
  driver: z.string(),
  laps: z.array(lapTimeSchema),
})

export type LapTime = z.infer<typeof lapTimeSchema>
export type PitStop = z.infer<typeof pitStopSchema>
export type Stint = z.infer<typeof stintSchema>
export type DriverSummary = z.infer<typeof driverSummarySchema>
export type DriverDetail = z.infer<typeof driverDetailSchema>
export type DriverLapsResponse = z.infer<typeof driverLapsResponseSchema>

export const driverKeys = {
  all: (season: number, round: number, scenario: ApiScenario) =>
    ['drivers', season, round, scenario] as const,
  detail: (driverId: string, season: number, round: number, scenario: ApiScenario) =>
    ['drivers', season, round, scenario, driverId] as const,
  laps: (driverId: string, season: number, round: number, scenario: ApiScenario) =>
    ['drivers', season, round, scenario, driverId, 'laps'] as const,
}

export async function fetchDriverDetail(
  driverId: string,
  season: number,
  round: number,
  scenario: ApiScenario,
): Promise<DriverDetail> {
  return driverDetailSchema.parse(
    await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId)}`, {
      scenario,
      season,
      round,
    }),
  )
}

export function useDrivers(season: number, round: number, scenarioOverride?: ApiScenario) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useQuery({
    queryKey: driverKeys.all(season, round, activeScenario),
    queryFn: async () =>
      driversResponseSchema.parse(
        await fetchJson<unknown>('/api/v1/drivers', {
          scenario: activeScenario,
          season,
          round,
        }),
      ),
  })
}

export function useDriver(
  driverId: string | undefined,
  season: number,
  round: number,
  scenarioOverride?: ApiScenario,
  options: { enabled?: boolean } = {},
) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useQuery({
    queryKey: driverKeys.detail(driverId ?? '', season, round, activeScenario),
    queryFn: () => fetchDriverDetail(driverId ?? '', season, round, activeScenario),
    enabled: Boolean(driverId) && (options.enabled ?? true),
  })
}

export function useDriverLaps(
  driverId: string | undefined,
  season: number,
  round: number,
  scenarioOverride?: ApiScenario,
) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useQuery({
    queryKey: driverKeys.laps(driverId ?? '', season, round, activeScenario),
    queryFn: async () =>
      driverLapsResponseSchema.parse(
        await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId ?? '')}/laps`, {
          scenario: activeScenario,
          season,
          round,
        }),
      ),
    enabled: Boolean(driverId),
  })
}
