import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useScenario } from '@/app/use-scenario'
import { fetchJson, type ApiScenario } from '@/shared/api/client'

const lapTimeSchema = z.object({
  lap: z.number().int().positive(),
  time: z.number().nonnegative(),
})

const pitStopSchema = z.object({
  lap: z.number().int().positive(),
  duration: z.number().nonnegative(),
})

const stintSchema = z.object({
  compound: z.enum(['soft', 'medium', 'hard']),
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
  all: (scenario: ApiScenario) => ['drivers', scenario] as const,
  detail: (driverId: string, scenario: ApiScenario) => ['drivers', scenario, driverId] as const,
  laps: (driverId: string, scenario: ApiScenario) =>
    ['drivers', scenario, driverId, 'laps'] as const,
}

export async function fetchDriverDetail(
  driverId: string,
  scenario: ApiScenario,
): Promise<DriverDetail> {
  return driverDetailSchema.parse(
    await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId)}`, { scenario }),
  )
}

export function useDrivers(scenarioOverride?: ApiScenario) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useQuery({
    queryKey: driverKeys.all(activeScenario),
    queryFn: async () =>
      driversResponseSchema.parse(
        await fetchJson<unknown>('/api/v1/drivers', { scenario: activeScenario }),
      ),
  })
}

export function useDriver(driverId: string | undefined, scenarioOverride?: ApiScenario) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useQuery({
    queryKey: driverKeys.detail(driverId ?? '', activeScenario),
    queryFn: () => fetchDriverDetail(driverId ?? '', activeScenario),
    enabled: Boolean(driverId),
  })
}

export function useDriverLaps(driverId: string | undefined, scenarioOverride?: ApiScenario) {
  const { scenario } = useScenario()
  const activeScenario = scenarioOverride ?? scenario

  return useQuery({
    queryKey: driverKeys.laps(driverId ?? '', activeScenario),
    queryFn: async () =>
      driverLapsResponseSchema.parse(
        await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId ?? '')}/laps`, {
          scenario: activeScenario,
        }),
      ),
    enabled: Boolean(driverId),
  })
}
