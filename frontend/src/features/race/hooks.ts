import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useScenario } from '@/app/use-scenario'
import { fetchJson } from '@/shared/api/client'
import type { Scenario } from '@/shared/scenario'

const lapTimeSchema = z.object({
  lap: z.number().int().positive(),
  time: z.number().nonnegative(),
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
})

const driversResponseSchema = z.object({
  drivers: z.array(driverSummarySchema),
})

const driverLapsResponseSchema = z.object({
  driver: z.string(),
  laps: z.array(lapTimeSchema),
})

export type LapTime = z.infer<typeof lapTimeSchema>
export type Stint = z.infer<typeof stintSchema>
export type DriverSummary = z.infer<typeof driverSummarySchema>
export type DriverDetail = z.infer<typeof driverDetailSchema>
export type DriverLapsResponse = z.infer<typeof driverLapsResponseSchema>

export const driverKeys = {
  all: (scenario: Scenario) => ['drivers', scenario] as const,
  detail: (driverId: string, scenario: Scenario) => ['drivers', scenario, driverId] as const,
  laps: (driverId: string, scenario: Scenario) => ['drivers', scenario, driverId, 'laps'] as const,
}

export function useDrivers() {
  const { scenario } = useScenario()

  return useQuery({
    queryKey: driverKeys.all(scenario),
    queryFn: async () =>
      driversResponseSchema.parse(await fetchJson<unknown>('/api/v1/drivers', { scenario })),
  })
}

export function useDriver(driverId: string | undefined) {
  const { scenario } = useScenario()

  return useQuery({
    queryKey: driverKeys.detail(driverId ?? '', scenario),
    queryFn: async () =>
      driverDetailSchema.parse(
        await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId ?? '')}`, {
          scenario,
        }),
      ),
    enabled: Boolean(driverId),
  })
}

export function useDriverLaps(driverId: string | undefined) {
  const { scenario } = useScenario()

  return useQuery({
    queryKey: driverKeys.laps(driverId ?? '', scenario),
    queryFn: async () =>
      driverLapsResponseSchema.parse(
        await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId ?? '')}/laps`, {
          scenario,
        }),
      ),
    enabled: Boolean(driverId),
  })
}
