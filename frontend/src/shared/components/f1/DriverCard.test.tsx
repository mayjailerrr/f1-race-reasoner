import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DriverCard } from './DriverCard'

describe('DriverCard', () => {
  it('renders the team color, number, flag, and driver identity', () => {
    const { container } = render(<DriverCard driver="leclerc" />)

    expect(container.querySelector('[data-team="ferrari"]')).toBeInTheDocument()
    expect(screen.getByTestId('driver-team-stripe')).toHaveClass('bg-red-600')
    expect(screen.getByText('Charles Leclerc')).toBeInTheDocument()
    expect(screen.getByText('16')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Monaco' })).toHaveTextContent('🇲🇨')
    expect(screen.getByText('LEC')).toBeInTheDocument()
  })

  it('uses the team provided by the live API when the driver is unknown', () => {
    const { container } = render(
      <DriverCard driver="mystery_driver" team="red_bull" number={99} variant="inline" />,
    )

    expect(container.querySelector('[data-team="red_bull"]')).toBeInTheDocument()
    expect(screen.getByTestId('driver-team-stripe')).toHaveClass('bg-blue-700')
    expect(screen.getByText('Mystery Driver')).toBeInTheDocument()
    expect(screen.getByText('99')).toBeInTheDocument()
  })

  it('renders trailing content for race standings', () => {
    render(<DriverCard driver="piastri" trailing={<span>1:23:45.6</span>} />)

    expect(screen.getByText('1:23:45.6')).toBeInTheDocument()
  })
})
