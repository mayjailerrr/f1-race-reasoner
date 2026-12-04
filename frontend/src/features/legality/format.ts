const VIOLATION_LABELS: Record<string, string> = {
  track_limits: 'Track limits',
  unsafe_release: 'Unsafe release',
  illegal_overtake: 'Illegal overtake',
}

export function driverName(driver: string): string {
  return driver
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function violationLabel(type: string): string {
  return VIOLATION_LABELS[type] ?? driverName(type)
}
