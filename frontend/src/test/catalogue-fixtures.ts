import type { SeasonCalendar } from '@/shared/api/catalogue'
import { calendarResponse } from './championship-fixtures'

const sprintRounds = new Set([5, 6, 11, 19, 21, 23])

export const seasonCalendarResponse: SeasonCalendar = {
  season: calendarResponse.season ?? 2024,
  races: calendarResponse.races.map((race) => ({
    round: race.round,
    raceName: race.sessionName ?? `Round ${race.round}`,
    circuit: race.circuitShortName ?? race.location ?? 'Unknown circuit',
    country: race.countryName ?? 'Unknown country',
    date: race.dateStart?.slice(0, 10) ?? '2024-01-01',
    isSprint: sprintRounds.has(race.round),
  })),
}
