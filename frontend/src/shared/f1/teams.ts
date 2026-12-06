export type KnownTeam = 'ferrari' | 'red_bull' | 'mercedes' | 'mclaren'

export type TeamTheme = {
  id: string
  name: string
  shortName: string
  primary: string
  secondary: string
  onPrimary: string
  chartColor: string
  logoUrl: string
}

function humanize(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export const TEAMS = {
  ferrari: {
    id: 'ferrari',
    name: 'Scuderia Ferrari',
    shortName: 'Ferrari',
    primary: 'bg-red-600',
    secondary: 'bg-amber-300',
    onPrimary: 'text-white',
    chartColor: '#dc2626',
    logoUrl: '/f1/teams/ferrari.svg',
  },
  red_bull: {
    id: 'red_bull',
    name: 'Red Bull Racing',
    shortName: 'Red Bull',
    primary: 'bg-blue-700',
    secondary: 'bg-amber-300',
    onPrimary: 'text-white',
    chartColor: '#1d4ed8',
    logoUrl: '/f1/teams/red-bull.svg',
  },
  mercedes: {
    id: 'mercedes',
    name: 'Mercedes-AMG Petronas',
    shortName: 'Mercedes',
    primary: 'bg-teal-400',
    secondary: 'bg-zinc-900',
    onPrimary: 'text-zinc-950',
    chartColor: '#2dd4bf',
    logoUrl: '/f1/teams/mercedes.svg',
  },
  mclaren: {
    id: 'mclaren',
    name: 'McLaren Racing',
    shortName: 'McLaren',
    primary: 'bg-orange-500',
    secondary: 'bg-sky-400',
    onPrimary: 'text-zinc-950',
    chartColor: '#f97316',
    logoUrl: '/f1/teams/mclaren.svg',
  },
} satisfies Record<KnownTeam, TeamTheme>

const FALLBACK_TEAM: TeamTheme = {
  id: 'unknown',
  name: 'Unknown team',
  shortName: 'Unknown team',
  primary: 'bg-muted-foreground',
  secondary: 'bg-muted',
  onPrimary: 'text-background',
  chartColor: '#71717a',
  logoUrl: '',
}

export function getTeam(team: string | null | undefined): TeamTheme {
  if (!team) {
    return FALLBACK_TEAM
  }

  const known = TEAMS[team as KnownTeam]

  if (known) {
    return known
  }

  return {
    ...FALLBACK_TEAM,
    id: team,
    name: humanize(team),
    shortName: humanize(team),
  }
}
