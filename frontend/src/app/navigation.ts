export type NavigationItem = {
  to: string
  label: string
  end?: boolean
}

export const navigationItems: NavigationItem[] = [
  { to: '/', label: 'Race', end: true },
  { to: '/legality', label: 'Legality' },
  { to: '/live', label: 'Live' },
  { to: '/strategy', label: 'Strategy' },
  { to: '/explain', label: 'Explain' },
]
