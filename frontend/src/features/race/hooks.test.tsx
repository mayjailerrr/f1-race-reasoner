import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { useDrivers } from './hooks'

describe('useDrivers', () => {
  it('returns drivers from the API', async () => {
    server.use(
      http.get('*/api/v1/drivers', () =>
        HttpResponse.json({
          drivers: [
            { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
            { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
          ],
        }),
      ),
    )

    const { result } = renderHook(() => useDrivers(), {
      wrapper: createTestWrapper(),
    })

    expect(result.current.isPending).toBe(true)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.drivers).toEqual([
      { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
      { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
    ])
  })
})
