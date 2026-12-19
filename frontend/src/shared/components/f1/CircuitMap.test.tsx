import { render, screen, within } from '@testing-library/react'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'

import { createTestWrapper } from '@/test/utils'
import { lapProgressAt } from '@/shared/f1/circuits'

import { CircuitMap, type CircuitMapDriver } from './CircuitMap'

const drivers: CircuitMapDriver[] = [
  { driver: 'norris', team: 'mclaren', number: 4, position: 1, progress: 0.04 },
  { driver: 'leclerc', team: 'ferrari', number: 16, position: 2, progress: 0.24 },
  { driver: 'verstappen', team: 'red_bull', number: 1, position: 3, progress: 0.44 },
  { driver: 'hamilton', team: 'mercedes', number: 44, position: 4, progress: 0.64 },
  { driver: 'piastri', team: 'mclaren', number: 81, position: 5, progress: 0.84 },
]

describe('CircuitMap', () => {
  it('renders one dot and one legend entry per driver', () => {
    render(<CircuitMap circuitName="Test Circuit" drivers={drivers} />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    const region = screen.getByRole('region', { name: 'Circuit map' })
    expect(within(region).getByText(/Test Circuit/)).toBeInTheDocument()
    expect(screen.getAllByTestId('circuit-driver-dot')).toHaveLength(drivers.length)

    const legend = within(region).getByRole('list', { name: 'Driver positions on circuit' })
    expect(within(legend).getAllByRole('listitem')).toHaveLength(drivers.length)
    expect(within(legend).getByText('Norris')).toBeInTheDocument()
    expect(within(legend).getByText('P1')).toBeInTheDocument()
  })

  it('renders the Monza circuit SVG for Monza', () => {
    render(<CircuitMap circuitName="Monza" drivers={drivers} />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    expect(screen.getByTestId('circuit-svg-monza')).toHaveAttribute('data-circuit', 'monza')
    expect(screen.queryByTestId('circuit-svg-generic')).not.toBeInTheDocument()
    expect(screen.getByText(/Monza · Monza/)).toBeInTheDocument()
  })

  it('falls back to the generic SVG for an unknown circuit', () => {
    render(<CircuitMap circuitName="Circuit de Nulle Part" drivers={drivers} />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    const svg = screen.getByTestId('circuit-svg-generic')
    expect(svg).toHaveAttribute('data-fallback', 'true')
    expect(screen.getByText(/Circuit de Nulle Part · Approximate track layout/)).toBeInTheDocument()
  })

  it('maps replay clock time to clamped lap progress and animated positions', () => {
    const sessionStart = '2024-09-01T13:00:00Z'
    const sessionStartMs = Date.parse(sessionStart)
    const lapStartedAt = new Date(sessionStartMs + 60_000).toISOString()

    expect(lapProgressAt({ lapStartedAt, lapDuration: 90 }, 105_000, sessionStartMs)).toBeCloseTo(
      0.5,
    )
    expect(lapProgressAt({ lapStartedAt, lapDuration: 90 }, 30_000, sessionStartMs)).toBe(0)
    expect(lapProgressAt({ lapStartedAt, lapDuration: 90 }, 400_000, sessionStartMs)).toBe(1)
    expect(lapProgressAt({ lapStartedAt, lapDuration: 0 }, 105_000, sessionStartMs)).toBeNull()
    expect(
      lapProgressAt({ lapStartedAt: null, lapDuration: 90 }, 105_000, sessionStartMs),
    ).toBeNull()

    const animatedDrivers: CircuitMapDriver[] = [
      {
        driver: 'norris',
        team: 'mclaren',
        number: 4,
        position: 1,
        progress: 0.04,
        lapStartedAt,
        lapDuration: 90,
      },
    ]

    const { rerender } = render(
      <CircuitMap
        circuitName="Monza"
        drivers={animatedDrivers}
        sessionStart={sessionStart}
        getSimNow={() => 105_000}
      />,
      { wrapper: createTestWrapper(['/?season=2024']) },
    )
    const dot = screen.getByTestId('circuit-driver-dot').parentElement
    const midpointProgress = Number(dot?.getAttribute('data-progress'))

    rerender(
      <CircuitMap
        circuitName="Monza"
        drivers={animatedDrivers}
        sessionStart={sessionStart}
        getSimNow={() => 135_000}
      />,
    )
    const laterProgress = Number(
      screen.getByTestId('circuit-driver-dot').parentElement?.getAttribute('data-progress'),
    )

    expect(midpointProgress).not.toBeCloseTo(0.04, 2)
    expect(laterProgress).toBeGreaterThan(midpointProgress)
  })

  it('shows a waiting message when no driver positions are available', () => {
    render(<CircuitMap circuitName="Another Circuit" drivers={[]} />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    expect(screen.getByText(/Waiting for driver positions/)).toBeInTheDocument()
  })

  it('has no axe violations with driver dots', async () => {
    const { container } = render(<CircuitMap circuitName="Monza" drivers={drivers} />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
        'label-content-name-mismatch': { enabled: false },
      },
    })

    expect(results.violations).toEqual([])
  })
})
