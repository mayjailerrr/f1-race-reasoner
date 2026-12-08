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

const strategyPath = '/strategy?season=2024&round=16'
let strategyRequestUrl = ''

describe('StrategyPage', () => {
  beforeEach(() => {
    strategyRequestUrl = ''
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

  it('renders the empty state without a selected race', () => {
    render(<StrategyPage />, { wrapper: createTestWrapper() })

    expect(screen.getByRole('heading', { name: 'Pick a race in the calendar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse calendar' })).toHaveAttribute(
      'href',
      '/calendar',
    )
  })

  it('renders 20 rows by default and paginates', async () => {
    const user = userEvent.setup()
    render(<StrategyPage />, { wrapper: createTestWrapper([strategyPath]) })

    expect(await screen.findAllByRole('button', { name: /^Select / })).toHaveLength(20)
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
})
