import type { RaceDetail, SeasonCalendar, SeasonsResponse } from '@/shared/api/catalogue'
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

export const seasonsResponse: SeasonsResponse = {
  seasons: [2023, 2024],
}

const monza = seasonCalendarResponse.races.find((race) => race.round === 16)!

export const raceDetailResponse: RaceDetail = {
  ...monza,
  sessions: [
    { name: 'Practice 1', date: '2024-08-30', time: '11:30:00Z' },
    { name: 'Practice 2', date: '2024-08-30', time: '15:00:00Z' },
    { name: 'Practice 3', date: '2024-08-31', time: '10:30:00Z' },
    { name: 'Qualifying', date: '2024-08-31', time: '14:00:00Z' },
    { name: 'Race', date: '2024-09-01', time: '13:00:00Z' },
  ],
}
