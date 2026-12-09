import { render, screen, within } from '@testing-library/react'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'

import { createTestWrapper } from '@/test/utils'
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
