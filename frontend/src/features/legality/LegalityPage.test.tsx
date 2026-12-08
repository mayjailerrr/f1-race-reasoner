import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SCENARIO_STORAGE_KEY } from '@/shared/scenario'
import { server } from '@/test/msw-server'
import { createTestWrapper } from '@/test/utils'
import { LegalityPage } from './LegalityPage'

const drivers = [
  { driver: 'leclerc', team: 'ferrari', totalTime: 1479.7 },
  { driver: 'verstappen', team: 'red_bull', totalTime: 1473.5 },
]

async function waitForDrivers() {
  await screen.findByRole('option', { name: 'Leclerc' })
}

const legalityPath = '/legality?season=2024&round=16'
let driversRequestUrl = ''

describe('LegalityPage', () => {
  beforeEach(() => {
    driversRequestUrl = ''
    server.use(
      http.get('*/api/v1/drivers', ({ request }) => {
        driversRequestUrl = request.url
        return HttpResponse.json({ drivers })
      }),
    )
  })

  it('renders the empty state without a selected race', () => {
    render(<LegalityPage />, { wrapper: createTestWrapper(['/legality']) })

    expect(screen.getByRole('heading', { name: 'Pick a race in the calendar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse calendar' })).toHaveAttribute(
      'href',
      '/calendar',
    )
  })

  it('shows the violations for an illegal lap', async () => {
    const checkRequest = vi.fn()
    server.use(
      http.post('*/api/v1/legality/check', async ({ request }) => {
        checkRequest(await request.json())
        return HttpResponse.json({
          legal: false,
          violations: [{ type: 'track_limits' }],
        })
      }),
    )

    const user = userEvent.setup()
    render(<LegalityPage />, { wrapper: createTestWrapper([legalityPath]) })

    await waitForDrivers()
    expect(driversRequestUrl).toContain('season=2024')
    expect(driversRequestUrl).toContain('round=16')
    await user.selectOptions(screen.getByLabelText('Driver'), 'leclerc')
    await user.type(screen.getByLabelText('Lap'), '3')
    await user.click(screen.getByRole('button', { name: 'Check legality' }))

    expect(await screen.findByText('Not legal')).toBeInTheDocument()
    expect(await screen.findByText('track_limits')).toBeInTheDocument()
    expect(checkRequest).toHaveBeenCalledWith({ driver: 'leclerc', lap: 3 })
  })

  it('sends the selected scenario in the request URL', async () => {
    let checkUrl = ''
    server.use(
      http.post('*/api/v1/legality/check', ({ request }) => {
        checkUrl = request.url
        return HttpResponse.json({ legal: true, violations: [] })
      }),
    )
    window.localStorage.setItem(SCENARIO_STORAGE_KEY, 'wet')

    const user = userEvent.setup()
    render(<LegalityPage />, { wrapper: createTestWrapper([legalityPath]) })

    await waitForDrivers()
    expect(screen.getByText('Wet scenario')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Driver'), 'leclerc')
    await user.type(screen.getByLabelText('Lap'), '3')
    await user.click(screen.getByRole('button', { name: 'Check legality' }))

    expect(await screen.findByText('Legal')).toBeInTheDocument()
    expect(new URL(checkUrl).searchParams.get('scenario')).toBe('wet')
  })

  it('shows a legal result when there are no violations', async () => {
    server.use(
      http.post('*/api/v1/legality/check', () =>
        HttpResponse.json({ legal: true, violations: [] }),
      ),
    )

    const user = userEvent.setup()
    render(<LegalityPage />, { wrapper: createTestWrapper([legalityPath]) })

    await waitForDrivers()
    await user.selectOptions(screen.getByLabelText('Driver'), 'verstappen')
    await user.type(screen.getByLabelText('Lap'), '1')
    await user.click(screen.getByRole('button', { name: 'Check legality' }))

    expect(await screen.findByText('Legal')).toBeInTheDocument()
    expect(await screen.findByText('No violations detected.')).toBeInTheDocument()
  })

  it('blocks invalid input with clear messages', async () => {
    const checkRequest = vi.fn()
    server.use(
      http.post('*/api/v1/legality/check', () => {
        checkRequest()
        return HttpResponse.json({ legal: true, violations: [] })
      }),
    )

    const user = userEvent.setup()
    render(<LegalityPage />, { wrapper: createTestWrapper([legalityPath]) })

    await waitForDrivers()
    await user.click(screen.getByRole('button', { name: 'Check legality' }))

    expect(await screen.findByText('Select a driver.')).toBeInTheDocument()
    expect(await screen.findByText('Lap must be at least 1.')).toBeInTheDocument()
    await waitFor(() => expect(checkRequest).not.toHaveBeenCalled())
  })
})
