import axe from 'axe-core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { WeatherBadge } from './WeatherBadge'

describe('WeatherBadge', () => {
  it.each([
    ['dry', 'Dry'],
    ['intermediate', 'Intermediate'],
    ['wet', 'Wet'],
  ] as const)('renders the %s state', (condition, label) => {
    render(<WeatherBadge condition={condition} />)

    const badge = screen.getByTestId('weather-badge')
    expect(badge).toHaveTextContent(label)
    expect(badge).toHaveAttribute('data-condition', condition)
  })

  it('uses an accessible name when the label is hidden', () => {
    render(<WeatherBadge condition="wet" showLabel={false} />)

    expect(screen.getByRole('img', { name: 'Weather: Wet' })).toBeInTheDocument()
  })

  it('has no axe violations for all three states', async () => {
    const { container } = render(
      <div>
        <WeatherBadge condition="dry" />
        <WeatherBadge condition="intermediate" />
        <WeatherBadge condition="wet" />
      </div>,
    )

    const results = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    })

    expect(results.violations).toEqual([])
  })
})
