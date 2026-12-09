import { useRaceOrNull } from '@/app/race-context'
import { useDrivers, useTeams, type SeasonDriver, type SeasonTeam } from '@/shared/api/roster'
import {
  driverFullName,
  driverShortName,
  toDriverProfile,
  toTeamTheme,
  type DriverProfile,
  type TeamTheme,
} from './roster'

export type SeasonRoster = {
  season: number | null
  teams: ReadonlyMap<string, SeasonTeam>
  drivers: ReadonlyMap<string, SeasonDriver>
  isPending: boolean
  isError: boolean
  teamTheme: (teamId: string | null | undefined) => TeamTheme
  teamName: (teamId: string | null | undefined) => string
  teamColor: (teamId: string | null | undefined) => string
  driverProfile: (driverId: string | null | undefined) => DriverProfile | null
  driverFullName: (driverId: string | null | undefined) => string
  driverShortName: (driverId: string | null | undefined) => string
}

export function useSeasonRoster(seasonOverride?: number | null): SeasonRoster {
  const context = useRaceOrNull()
  const season = seasonOverride === undefined ? (context?.season ?? null) : seasonOverride
  const teamsQuery = useTeams(season)
  const driversQuery = useDrivers(season)

  const teams = new Map((teamsQuery.data?.teams ?? []).map((team) => [team.team, team]))
  const drivers = new Map(
    (driversQuery.data?.drivers ?? []).map((driver) => [driver.driver, driver]),
  )

  const teamTheme = (teamId: string | null | undefined) =>
    toTeamTheme(teamId ? teams.get(teamId) : undefined, teamId)
  const driverProfile = (driverId: string | null | undefined) =>
    toDriverProfile(driverId ? drivers.get(driverId) : undefined)

  return {
    season,
    teams,
    drivers,
    isPending: season !== null && (teamsQuery.isPending || driversQuery.isPending),
    isError: teamsQuery.isError || driversQuery.isError,
    teamTheme,
    teamName: (teamId) => teamTheme(teamId).name,
    teamColor: (teamId) => teamTheme(teamId).primary,
    driverProfile,
    driverFullName: (driverId) => driverFullName(driverId, driverProfile(driverId)),
    driverShortName: (driverId) => driverShortName(driverId, driverProfile(driverId)),
  }
}
