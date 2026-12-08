import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { BestStrategyPanel } from './BestStrategyPanel'
import { formatRaceTime } from './format'

const best = {
  strategy: ['soft', 'hard'],
  time: 1415.3,
}

describe('BestStrategyPanel', () => {
  beforeEach(() => {
    server.use(http.post('*/api/v1/strategy/best', () => HttpResponse.json(best)))
  })

  it('renders the optimal compound chips and total time', async () => {
    render(<BestStrategyPanel driver="leclerc" season={2024} round={16} />, {
      wrapper: createTestWrapper(),
    })

    const panel = await screen.findByRole('region', { name: 'Best legal strategy' })
    expect(await within(panel).findByText('Soft')).toBeInTheDocument()
    expect(within(panel).getByText('Hard')).toBeInTheDocument()
    expect(within(panel).getByText(formatRaceTime(best.time))).toBeInTheDocument()
  })

  it('does not show the stale findall limitation note', async () => {
    render(<BestStrategyPanel driver="leclerc" season={2024} round={16} />, {
      wrapper: createTestWrapper(),
    })

    const panel = await screen.findByRole('region', { name: 'Best legal strategy' })
    expect(within(panel).queryByText(/Explanation not available for this query/)).toBeNull()
  })
})
