import { useSeasonRoster } from './use-season-roster'

export function useTeamColor(teamId: string | null | undefined, season?: number | null) {
  return useSeasonRoster(season).teamTheme(teamId).primary
}
