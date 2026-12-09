import type { SeasonDriver, SeasonTeam } from '@/shared/api/roster'
import { nationalityCode } from './countries'

export type TeamTheme = {
  id: string
  name: string
  shortName: string
  primary: string
  secondary: string
  onPrimary: string
  chartColor: string
}

export type DriverProfile = {
  id: string
  name: string
  shortName: string
  number: number | null
  code: string | null
  team: string | null
  country: string | null
  countryCode: string
}

export const FALLBACK_TEAM: TeamTheme = {
  id: 'unknown',
  name: 'Unknown team',
  shortName: 'Unknown team',
  primary: '#71717a',
  secondary: '#52525b',
  onPrimary: '#ffffff',
  chartColor: '#71717a',
}

export function humanize(value: string | null | undefined): string {
  if (!value) {
    return ''
  }

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function shortNameFromFullName(name: string): string {
  return name.trim().split(/\s+/).at(-1) || name
}

function isHexColor(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map(
    (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  )
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )

  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background))
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background))

  return (lighter + 0.05) / (darker + 0.05)
}

export function readableTextColor(background: string): string {
  const white = '#ffffff'
  const black = '#09090b'

  return contrastRatio(white, background) >= contrastRatio(black, background) ? white : black
}

export function toTeamTheme(
  team: SeasonTeam | null | undefined,
  teamId: string | null | undefined,
): TeamTheme {
  const id = team?.team ?? teamId ?? FALLBACK_TEAM.id

  if (!team) {
    const fallbackName = humanize(id) || FALLBACK_TEAM.name

    return {
      ...FALLBACK_TEAM,
      id,
      name: fallbackName,
      shortName: fallbackName,
    }
  }

  const name = team.name.trim() || humanize(id)
  const primary = isHexColor(team.colors.primary) ? team.colors.primary : FALLBACK_TEAM.primary
  const secondary = isHexColor(team.colors.secondary)
    ? team.colors.secondary
    : FALLBACK_TEAM.secondary

  return {
    id,
    name,
    shortName: name,
    primary,
    secondary,
    onPrimary: readableTextColor(primary),
    chartColor: primary,
  }
}

export function toDriverProfile(driver: SeasonDriver | null | undefined): DriverProfile | null {
  if (!driver) {
    return null
  }

  return {
    id: driver.driver,
    name: driver.name,
    shortName: shortNameFromFullName(driver.name),
    number: driver.number,
    code: driver.code,
    team: driver.team,
    country: driver.nationality,
    countryCode: nationalityCode(driver.nationality),
  }
}

export function driverFullName(
  driverId: string | null | undefined,
  profile: DriverProfile | null | undefined,
): string {
  if (!driverId) {
    return 'Unknown driver'
  }

  return profile?.name ?? humanize(driverId)
}

export function driverShortName(
  driverId: string | null | undefined,
  profile: DriverProfile | null | undefined,
): string {
  if (!driverId) {
    return 'Unknown driver'
  }

  return profile?.shortName ?? humanize(driverId)
}
