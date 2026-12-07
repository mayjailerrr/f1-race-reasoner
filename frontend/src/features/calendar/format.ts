import type { CalendarRace } from './hooks'

export type RaceStatus = 'completed' | 'upcoming' | 'cancelled'

export function formatRaceTitle(race: CalendarRace): string {
  const name = race.sessionName?.trim()

  if (name && !/^(race|grand prix)$/i.test(name)) {
    return name
  }

  const location = race.location ?? race.countryName
  return location ? `${location} Grand Prix` : 'Grand Prix'
}

export function formatRaceDate(value: string | null): string {
  if (!value) {
    return 'Date to be confirmed'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function raceStatus(race: CalendarRace): RaceStatus {
  if (race.isCancelled) {
    return 'cancelled'
  }

  const end = race.dateEnd ?? race.dateStart
  if (!end) {
    return 'upcoming'
  }

  const date = new Date(end)
  if (Number.isNaN(date.getTime())) {
    return 'upcoming'
  }

  return date.getTime() <= Date.now() ? 'completed' : 'upcoming'
}

export function raceStatusLabel(status: RaceStatus): string {
  if (status === 'completed') {
    return 'Completed'
  }

  if (status === 'cancelled') {
    return 'Cancelled'
  }

  return 'Upcoming'
}
