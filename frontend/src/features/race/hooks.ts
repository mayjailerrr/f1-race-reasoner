import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { fetchJson } from '@/shared/api/client'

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
  all: ['drivers'] as const,
  detail: (driverId: string) => ['drivers', driverId] as const,
  laps: (driverId: string) => ['drivers', driverId, 'laps'] as const,
}

export function useDrivers() {
  return useQuery({
    queryKey: driverKeys.all,
    queryFn: async () => driversResponseSchema.parse(await fetchJson<unknown>('/api/v1/drivers')),
  })
}

export function useDriver(driverId: string | undefined) {
  return useQuery({
    queryKey: driverKeys.detail(driverId ?? ''),
    queryFn: async () =>
      driverDetailSchema.parse(
        await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId ?? '')}`),
      ),
    enabled: Boolean(driverId),
  })
}

export function useDriverLaps(driverId: string | undefined) {
  return useQuery({
    queryKey: driverKeys.laps(driverId ?? ''),
    queryFn: async () =>
      driverLapsResponseSchema.parse(
        await fetchJson<unknown>(`/api/v1/drivers/${encodeURIComponent(driverId ?? '')}/laps`),
      ),
    enabled: Boolean(driverId),
  })
}
