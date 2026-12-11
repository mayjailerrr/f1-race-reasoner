import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { StrategyPage } from './StrategyPage'
import { formatRaceTime, strategyLabel } from './format'
import type { Compound, Strategy } from './hooks'

const drivers = [
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
  { driver: 'hamilton', team: 'mercedes', totalTime: 1477.2 },
]

const compounds: Compound[] = ['soft', 'medium', 'hard']

function buildStrategies(): Strategy[] {
  const sets: Compound[][] = []

  for (const first of compounds) {
    for (const second of compounds) {
      if (first !== second) {
        sets.push([first, second])
      }
    }
  }

  for (const first of compounds) {
    for (const second of compounds) {
      for (const third of compounds) {
        if (new Set([first, second, third]).size > 1) {
          sets.push([first, second, third])
        }
      }
    }
  }

  return sets.slice(0, 30).map((strategy, index) => ({
    strategy,
    pitStops: strategy.length - 1,
    totalTime: 1470 + index,
  }))
}

const strategies = buildStrategies()

const mixedWeather = [
  ...Array.from({ length: 7 }, (_, index) => ({ lap: index + 1, condition: 'dry' })),
  ...Array.from({ length: 5 }, (_, index) => ({ lap: index + 8, condition: 'wet' })),
  ...Array.from({ length: 3 }, (_, index) => ({ lap: index + 13, condition: 'dry' })),
]

const strategyPath = '/strategy?season=2024&round=16'
let strategyRequestUrl = ''
let liveStrategyRequestUrl = ''
let liveStrategyBody: { driver: string; lap: number; page: number; pageSize: number } | null = null

describe('StrategyPage', () => {
  beforeEach(() => {
    strategyRequestUrl = ''
    liveStrategyRequestUrl = ''
    liveStrategyBody = null
    server.use(
      http.get('*/api/v1/drivers', () => HttpResponse.json({ drivers })),
      http.post('*/api/v1/strategy/legal', async ({ request }) => {
        strategyRequestUrl = request.url
        const body = (await request.json()) as { page: number; pageSize: number }
        const start = (body.page - 1) * body.pageSize
        return HttpResponse.json({
          strategies: strategies.slice(start, start + body.pageSize),
          page: body.page,
          pageSize: body.pageSize,
          total: strategies.length,
          totalPages: Math.ceil(strategies.length / body.pageSize),
        })
      }),
      http.post('*/api/v1/strategy/best', async ({ request }) => {
        const body = (await request.json()) as { driver: string }
        const best = strategies[body.driver === 'hamilton' ? 1 : 0]!
        return HttpResponse.json({
          strategy: best.strategy,
          time: best.totalTime,
        })
      }),
      http.post('*/api/v1/strategy/evaluate', async ({ request }) => {
        const body = (await request.json()) as { strategy: Compound[] }
        const key = body.strategy.join('>')
        const found = strategies.find((item) => item.strategy.join('>') === key)
        return HttpResponse.json({
          totalTime: found?.totalTime ?? 0,
          pitStops: found?.pitStops ?? 0,
        })
      }),
    )
  })

  it('renders 20 rows by default and paginates', async () => {
    const user = userEvent.setup()
    render(<StrategyPage />, { wrapper: createTestWrapper([strategyPath]) })

    expect(
      await screen.findAllByRole('button', { name: /^Select / }, { timeout: 5_000 }),
    ).toHaveLength(20)
    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument()
    expect(strategyRequestUrl).toContain('season=2024')
    expect(strategyRequestUrl).toContain('round=16')

    await user.click(screen.getByRole('button', { name: 'Next page' }))

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Select / })).toHaveLength(10),
    )
    expect(screen.getByText(/Page 2 of 2/)).toBeInTheDocument()
  })

  it('shows the optimal strategy for the selected driver', async () => {
    const user = userEvent.setup()
    render(<StrategyPage />, { wrapper: createTestWrapper([strategyPath]) })

    const panel = await screen.findByRole('region', { name: 'Best legal strategy' })
    expect(
      await within(panel).findByText(formatRaceTime(strategies[0]!.totalTime)),
    ).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Driver'), 'hamilton')

    expect(await screen.findByRole('img', { name: 'Lewis Hamilton' })).toHaveTextContent('LH')
    expect(
      await within(panel).findByText(formatRaceTime(strategies[1]!.totalTime)),
    ).toBeInTheDocument()
  })

  it('shows the evaluated time when a row is selected', async () => {
    const user = userEvent.setup()
    render(<StrategyPage />, { wrapper: createTestWrapper([strategyPath]) })

    await user.click(
      await screen.findByRole('button', {
        name: `Select ${strategyLabel(strategies[0]!.strategy)}`,
      }),
    )

    const panel = screen.getByRole('region', { name: 'Selected strategy evaluation' })
    expect(await within(panel).findByText('Total time')).toBeInTheDocument()
    expect(
      await within(panel).findByText(formatRaceTime(strategies[0]!.totalTime)),
    ).toBeInTheDocument()
    expect(within(panel).getByText('Pit stops')).toBeInTheDocument()
  })

  it('renders the comparison chart after adding two strategies', async () => {
    const user = userEvent.setup()
    render(<StrategyPage />, { wrapper: createTestWrapper([strategyPath]) })

    await user.click(
      await screen.findByRole('button', {
        name: `Select ${strategyLabel(strategies[0]!.strategy)}`,
      }),
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add to comparison' })).toBeEnabled(),
    )
    await user.click(screen.getByRole('button', { name: 'Add to comparison' }))
    expect(screen.getByText('1 / 5')).toBeInTheDocument()

    await user.click(
      await screen.findByRole('button', {
        name: `Select ${strategyLabel(strategies[1]!.strategy)}`,
      }),
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add to comparison' })).toBeEnabled(),
    )
    await user.click(screen.getByRole('button', { name: 'Add to comparison' }))

    expect(
      await screen.findByRole('img', { name: 'Strategy comparison chart' }),
    ).toBeInTheDocument()
    expect(screen.getByText('2 / 5')).toBeInTheDocument()
  })

  it('marks dry compounds as slow, not illegal, on wet laps for the mixed scenario', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('*/api/v1/weather', () =>
        HttpResponse.json({ scenario: 'mixed', weather: mixedWeather }),
      ),
    )

    render(<StrategyPage />, {
      wrapper: createTestWrapper([`${strategyPath}&scenario=mixed`]),
    })

    const builder = await screen.findByRole('region', { name: 'Build a strategy' })
    const wetRun = await within(builder).findByRole('button', { name: /Laps 8–12/ })

    const stint1 = within(builder).getByRole('group', { name: 'Stint 1' })
    const soft = within(stint1).getByRole('button', { name: 'Soft' })
    expect(soft).not.toHaveAttribute('aria-disabled')

    await user.click(wetRun)

    expect(soft).not.toHaveAttribute('aria-disabled')
    expect(within(builder).getAllByText(/Off the pace on a wet track/).length).toBeGreaterThan(0)
    expect(await within(builder).findByText(/will be slow on a wet track/)).toBeInTheDocument()

    await user.hover(soft)

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'It is legal, but you will lose race time.',
    )
  })

  it('uses the current lap, live strategies, and completed stints during a live session', async () => {
    const liveSession = {
      sessionKey: 20240901,
      meetingKey: 20240901,
      year: 2024,
      sessionName: 'Race',
      sessionType: 'Race',
      countryName: 'Italy',
      location: 'Monza',
      circuitShortName: 'Monza',
      dateStart: '2024-09-01T13:00:00+00:00',
      dateEnd: '2024-09-01T15:00:00+00:00',
      isCancelled: false,
      source: 'replay',
      updatedAt: '2024-09-01T13:05:00+00:00',
    }
    const liveStrategies: Strategy[] = [
      { strategy: ['unknown', 'hard'], pitStops: 1, totalTime: 890 },
      { strategy: ['medium', 'soft'], pitStops: 1, totalTime: 892 },
    ]

    server.use(
      http.get('*/api/v1/live/sessions/current', () => HttpResponse.json(liveSession)),
      http.get('*/api/v1/live/timing', () =>
        HttpResponse.json({
          session: liveSession,
          timing: [
            {
              position: 1,
              driver: 'leclerc',
              driverNumber: 16,
              team: 'ferrari',
              laps: 20,
              lastLap: 20,
              lastLapTime: 90.2,
              bestLapTime: 89.8,
              compound: 'hard',
              tyreAge: 8,
            },
          ],
        }),
      ),
      http.get('*/api/v1/drivers/leclerc', () =>
        HttpResponse.json({
          ...drivers[0],
          laps: [],
          stints: [
            { compound: 'medium', startLap: 1, endLap: 12 },
            { compound: 'hard', startLap: 13, endLap: 20 },
          ],
          pitStops: [],
        }),
      ),
      http.post('*/api/v1/strategy/legal-live', async ({ request }) => {
        liveStrategyRequestUrl = request.url
        const body = (await request.json()) as {
          driver: string
          lap: number
          page: number
          pageSize: number
        }
        liveStrategyBody = body
        return HttpResponse.json({
          strategies: liveStrategies,
          page: body.page,
          pageSize: body.pageSize,
          total: liveStrategies.length,
          totalPages: 1,
        })
      }),
      http.post('*/api/v1/strategy/best-live', () =>
        HttpResponse.json({
          strategy: liveStrategies[0]!.strategy,
          time: liveStrategies[0]!.totalTime,
        }),
      ),
    )

    render(<StrategyPage />, { wrapper: createTestWrapper([strategyPath]) })

    expect(await screen.findByText('LIVE · Lap 20')).toBeInTheDocument()
    expect(await screen.findAllByRole('button', { name: /^Select / })).toHaveLength(2)

    const stints = await screen.findByRole('region', { name: 'Stints already done' })
    expect(within(stints).getByText('Medium')).toBeInTheDocument()
    expect(within(stints).getByText('L1–L12')).toBeInTheDocument()
    expect(within(stints).getByText('Hard')).toBeInTheDocument()
    expect(within(stints).getByText('L13–L20')).toBeInTheDocument()

    expect(liveStrategyRequestUrl).toContain('scenario=live')
    expect(liveStrategyBody).toMatchObject({ driver: 'leclerc', lap: 20 })
    expect(
      await within(screen.getByRole('region', { name: 'Best legal strategy' })).findByText(
        formatRaceTime(liveStrategies[0]!.totalTime),
      ),
    ).toBeInTheDocument()
  })
})
