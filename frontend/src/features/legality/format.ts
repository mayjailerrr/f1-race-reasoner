const VIOLATION_LABELS: Record<string, string> = {
  track_limits: 'Track limits',
  unsafe_release: 'Unsafe release',
  illegal_overtake: 'Illegal overtake',
  drs_violation: 'DRS violation',
  vsc_delta_violation: 'VSC delta violation',
  blue_flag_violation: 'Blue flag violation',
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
