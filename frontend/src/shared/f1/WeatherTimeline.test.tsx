import axe from 'axe-core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { WeatherTimeline } from './WeatherTimeline'
import type { WeatherTimelineEntry } from './weather'

const mixedTimeline: WeatherTimelineEntry[] = [
  ...Array.from({ length: 7 }, (_, index) => ({
    lap: index + 1,
    condition: 'dry' as const,
  })),
  ...Array.from({ length: 5 }, (_, index) => ({
    lap: index + 8,
    condition: 'wet' as const,
  })),
  ...Array.from({ length: 3 }, (_, index) => ({
    lap: index + 13,
    condition: 'dry' as const,
  })),
]

describe('WeatherTimeline', () => {
  it('shows the mixed timeline with the change at lap 8', () => {
    render(<WeatherTimeline entries={mixedTimeline} totalLaps={15} />)

    expect(screen.getByText('Laps 1–7')).toBeInTheDocument()
    expect(screen.getByText('Laps 8–12')).toBeInTheDocument()
    expect(screen.getByText('Laps 13–15')).toBeInTheDocument()
    expect(screen.getAllByText('Wet').length).toBeGreaterThan(0)
  })

  it('reports the selected run start lap', async () => {
    const user = userEvent.setup()
    const onSelectLap = vi.fn()

    render(
      <WeatherTimeline
        entries={mixedTimeline}
        totalLaps={15}
        activeLap={8}
        onSelectLap={onSelectLap}
      />,
    )

    await user.click(screen.getByRole('button', { name: /Laps 8–12/ }))

    expect(onSelectLap).toHaveBeenCalledWith(8)
    expect(screen.getByRole('button', { name: /Laps 8–12/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('has no axe violations', async () => {
    const { container } = render(
      <WeatherTimeline
        entries={mixedTimeline}
        totalLaps={15}
        activeLap={8}
        onSelectLap={() => {}}
      />,
    )

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
      },
    })

    expect(results.violations).toEqual([])
  })
})
