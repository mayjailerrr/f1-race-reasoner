import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { fetchDriverDetail, useDrivers } from './hooks'

describe('useDrivers', () => {
  it('returns drivers from the API for the selected race', async () => {
    let requestUrl = ''

    server.use(
      http.get('*/api/v1/drivers', ({ request }) => {
        requestUrl = request.url
        return HttpResponse.json({
          drivers: [
            { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
            { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
          ],
        })
      }),
    )

    const { result } = renderHook(() => useDrivers(2024, 16), {
      wrapper: createTestWrapper(),
    })

    expect(result.current.isPending).toBe(true)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.drivers).toEqual([
      { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
      { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
    ])
    expect(requestUrl).toContain('season=2024')
    expect(requestUrl).toContain('round=16')
  })
})

describe('fetchDriverDetail', () => {
  it('accepts wet-weather and unknown stint compounds from the API', async () => {
    server.use(
      http.get('*/api/v1/drivers/leclerc', () =>
        HttpResponse.json({
          driver: 'leclerc',
          team: 'ferrari',
          totalTime: 1479.7,
          laps: [{ lap: 1, time: 92.3 }],
          stints: [
            { compound: 'intermediate', startLap: 1, endLap: 10 },
            { compound: 'wet', startLap: 11, endLap: 20 },
            { compound: 'unknown', startLap: 21, endLap: 30 },
          ],
          pitStops: [],
        }),
      ),
    )

    const detail = await fetchDriverDetail('leclerc', 2024, 16, 'mixed')

    expect(detail.stints.map((stint) => stint.compound)).toEqual(['intermediate', 'wet', 'unknown'])
  })
})
