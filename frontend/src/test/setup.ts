import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'

import { raceDetailResponse, seasonCalendarResponse, seasonsResponse } from './catalogue-fixtures'
import { server } from './msw-server'
import { seasonDriversResponse, seasonTeamsResponse } from './roster-fixtures'

document.documentElement.lang = 'en'
document.title = 'F1 RaceReasoner'

if (!document.querySelector('meta[name="viewport"]')) {
  const viewport = document.createElement('meta')
  viewport.name = 'viewport'
  viewport.content = 'width=device-width, initial-scale=1.0'
  document.head.append(viewport)
}

if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })
}

if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () => 'blob:mock'
}

if (typeof URL.revokeObjectURL !== 'function') {
  URL.revokeObjectURL = () => {}
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

beforeEach(() => {
  server.use(
    http.get('*/api/v1/seasons', () => HttpResponse.json(seasonsResponse)),
    http.get('*/api/v1/calendar/:year', ({ params }) =>
      HttpResponse.json({
        ...seasonCalendarResponse,
        season: Number(params.year),
      }),
    ),
    http.get('*/api/v1/seasons/:year/teams', ({ params }) =>
      HttpResponse.json({
        ...seasonTeamsResponse,
        season: Number(params.year),
      }),
    ),
    http.get('*/api/v1/seasons/:year/drivers', ({ params }) =>
      HttpResponse.json({
        ...seasonDriversResponse,
        season: Number(params.year),
      }),
    ),
    http.get('*/api/v1/races/:year/:round', () => HttpResponse.json(raceDetailResponse)),
    http.get('*/api/v1/weather', ({ request }) => {
      const scenario = new URL(request.url).searchParams.get('scenario') ?? 'dry'
      const condition = scenario === 'wet' ? 'wet' : 'dry'

      return HttpResponse.json({
        scenario,
        weather: Array.from({ length: 15 }, (_, index) => ({
          lap: index + 1,
          condition,
        })),
      })
    }),
    http.get('*/api/v1/live/sessions/current', () =>
      HttpResponse.json(
        {
          error: {
            code: 'NOT_FOUND',
            message: 'No live session is available.',
          },
        },
        { status: 404 },
      ),
    ),
    http.get('*/api/v1/live/control', () => HttpResponse.json({ state: 'playing', speed: 10 })),
  )
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
  window.localStorage.clear()
})

afterAll(() => {
  server.close()
})
