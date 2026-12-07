export type NavigationItem = {
  to: string
  label: string
  end?: boolean
}

export const navigationItems: NavigationItem[] = [
  { to: '/', label: 'Race', end: true },
  { to: '/calendar', label: 'Calendar' },
  { to: '/standings', label: 'Standings' },
  { to: '/legality', label: 'Legality' },
  { to: '/live', label: 'Live' },
  { to: '/strategy', label: 'Strategy' },
  { to: '/explain', label: 'Explain' },
]
