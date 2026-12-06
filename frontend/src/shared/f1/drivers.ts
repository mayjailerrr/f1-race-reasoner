import type { KnownTeam } from './teams'

export type DriverProfile = {
  id: string
  name: string
  shortName: string
  number: number
  code: string
  team: KnownTeam
  country: string
  countryCode: string
  headshotUrl: string
}

function humanize(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export const DRIVERS = {
  leclerc: {
    id: 'leclerc',
    name: 'Charles Leclerc',
    shortName: 'Leclerc',
    number: 16,
    code: 'LEC',
    team: 'ferrari',
    country: 'Monaco',
    countryCode: 'MC',
    headshotUrl: '/f1/drivers/leclerc.svg',
  },
  sainz: {
    id: 'sainz',
    name: 'Carlos Sainz',
    shortName: 'Sainz',
    number: 55,
    code: 'SAI',
    team: 'ferrari',
    country: 'Spain',
    countryCode: 'ES',
    headshotUrl: '/f1/drivers/sainz.svg',
  },
  verstappen: {
    id: 'verstappen',
    name: 'Max Verstappen',
    shortName: 'Verstappen',
    number: 1,
    code: 'VER',
    team: 'red_bull',
    country: 'Netherlands',
    countryCode: 'NL',
    headshotUrl: '/f1/drivers/verstappen.svg',
  },
  hamilton: {
    id: 'hamilton',
    name: 'Lewis Hamilton',
    shortName: 'Hamilton',
    number: 44,
    code: 'HAM',
    team: 'mercedes',
    country: 'United Kingdom',
    countryCode: 'GB',
    headshotUrl: '/f1/drivers/hamilton.svg',
  },
  piastri: {
    id: 'piastri',
    name: 'Oscar Piastri',
    shortName: 'Piastri',
    number: 81,
    code: 'PIA',
    team: 'mclaren',
    country: 'Australia',
    countryCode: 'AU',
    headshotUrl: '/f1/drivers/piastri.svg',
  },
  norris: {
    id: 'norris',
    name: 'Lando Norris',
    shortName: 'Norris',
    number: 4,
    code: 'NOR',
    team: 'mclaren',
    country: 'United Kingdom',
    countryCode: 'GB',
    headshotUrl: '/f1/drivers/norris.svg',
  },
} satisfies Record<string, DriverProfile>

export function getDriver(driver: string | null | undefined): DriverProfile | null {
  if (!driver) {
    return null
  }

  return DRIVERS[driver as keyof typeof DRIVERS] ?? null
}

export function driverFullName(driver: string | null | undefined): string {
  if (!driver) {
    return 'Unknown driver'
  }

  return getDriver(driver)?.name ?? humanize(driver)
}

export function driverShortName(driver: string | null | undefined): string {
  if (!driver) {
    return 'Unknown driver'
  }

  return getDriver(driver)?.shortName ?? humanize(driver)
}

export function countryFlag(countryCode: string): string {
  const code = countryCode.trim().toUpperCase()

  if (!/^[A-Z]{2}$/.test(code)) {
    return ''
  }

  return Array.from(code)
    .map((letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)))
    .join('')
}
