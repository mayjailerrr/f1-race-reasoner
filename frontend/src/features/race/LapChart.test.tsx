import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { createTestWrapper } from '@/test/utils'
import type { DriverDetail } from './hooks'
import { LapChart } from './LapChart'
import { buildLapChartData } from './lapChartData'

function driver(
  id: string,
  team: string,
  lapTimes: number[],
  pitStops: Array<{ lap: number; duration: number }> = [],
): DriverDetail {
  return {
    driver: id,
    team,
    totalTime: lapTimes.reduce((sum, time) => sum + time, 0),
    laps: lapTimes.map((time, index) => ({ lap: index + 1, time })),
    stints: [],
    pitStops,
  }
}

const drivers = [
  driver('norris', 'mclaren', [90, 90, 91, 90, 90], [{ lap: 3, duration: 24 }]),
  driver('leclerc', 'ferrari', [91, 90, 90, 91, 90], [{ lap: 4, duration: 24 }]),
  driver('verstappen', 'red_bull', [89, 92, 90, 90, 91], [{ lap: 2, duration: 23 }]),
  driver('hamilton', 'mercedes', [92, 91, 92, 90, 90], [{ lap: 4, duration: 24 }]),
  driver('piastri', 'mclaren', [93, 90, 91, 92, 91], [{ lap: 3, duration: 25 }]),
]

describe('LapChart', () => {
  it('renders one line for each driver and marks pit stops', () => {
    const { container } = render(<LapChart drivers={drivers} />, {
      wrapper: createTestWrapper(['/?season=2024']),
    })

    expect(
      screen.getByRole('figure', { name: /Position by lap chart for the top five drivers/ }),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(drivers.length)
    expect(container.querySelectorAll('.recharts-reference-dot').length).toBeGreaterThan(0)
  })

  it('estimates positions from cumulative lap times', () => {
    const rows = buildLapChartData([
      driver('leclerc', 'ferrari', [90, 90]),
      driver('sainz', 'ferrari', [91, 80]),
    ])

    expect(rows[0]).toMatchObject({ lap: 1, leclerc: 1, sainz: 2 })
    expect(rows[1]).toMatchObject({ lap: 2, leclerc: 2, sainz: 1 })
  })
})
