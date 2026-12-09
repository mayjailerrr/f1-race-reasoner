import type { DriverDetail } from './hooks'

export type LapChartRow = {
  lap: number
  [driver: string]: number | undefined
}

export type PitStopMarker = {
  driver: string
  lap: number
  position: number
  color: string
  name: string
}

export type LapChartRoster = {
  teamColor: (teamId: string | null | undefined) => string
  driverShortName: (driverId: string | null | undefined) => string
}

export function buildLapChartData(drivers: DriverDetail[]): LapChartRow[] {
  let maxLap = 0

  for (const driver of drivers) {
    for (const lap of driver.laps) {
      maxLap = Math.max(maxLap, lap.lap)
    }
  }

  const cumulative = new Map(drivers.map((driver) => [driver.driver, 0]))
  const rows: LapChartRow[] = []

  for (let lap = 1; lap <= maxLap; lap += 1) {
    const completed: Array<{ driver: string; time: number }> = []

    for (const driver of drivers) {
      const lapTime = driver.laps.find((entry) => entry.lap === lap)

      if (lapTime) {
        cumulative.set(driver.driver, (cumulative.get(driver.driver) ?? 0) + lapTime.time)
      }

      if (driver.laps.some((entry) => entry.lap <= lap)) {
        completed.push({
          driver: driver.driver,
          time: cumulative.get(driver.driver) ?? Number.POSITIVE_INFINITY,
        })
      }
    }

    completed.sort(
      (left, right) => left.time - right.time || left.driver.localeCompare(right.driver),
    )

    const row: LapChartRow = { lap }
    completed.forEach((entry, index) => {
      row[entry.driver] = index + 1
    })
    rows.push(row)
  }

  return rows
}

export function buildPitStopMarkers(
  drivers: DriverDetail[],
  rows: LapChartRow[],
  roster: LapChartRoster,
): PitStopMarker[] {
  return drivers.flatMap((driver) => {
    const color = roster.teamColor(driver.team)
    const name = roster.driverShortName(driver.driver)

    return driver.pitStops.flatMap((stop) => {
      const row = rows.find((entry) => entry.lap === stop.lap)
      const position = row?.[driver.driver]

      if (typeof position !== 'number') {
        return []
      }

      return [
        {
          driver: driver.driver,
          lap: stop.lap,
          position,
          color,
          name,
        },
      ]
    })
  })
}
