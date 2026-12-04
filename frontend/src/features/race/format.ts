const TEAM_META: Record<string, { label: string; color: string }> = {
  ferrari: { label: 'Ferrari', color: 'bg-red-600' },
  red_bull: { label: 'Red Bull', color: 'bg-blue-700' },
  mercedes: { label: 'Mercedes', color: 'bg-teal-400' },
  mclaren: { label: 'McLaren', color: 'bg-orange-500' },
}

const COMPOUND_CLASSES: Record<string, string> = {
  soft: 'bg-red-600/15 text-red-700 ring-red-600/25 dark:text-red-400',
  medium: 'bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-400',
  hard: 'bg-zinc-500/15 text-zinc-700 ring-zinc-500/25 dark:text-zinc-300',
}

export function titleCase(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function teamMeta(team: string) {
  return TEAM_META[team] ?? { label: titleCase(team), color: 'bg-muted-foreground' }
}

export function compoundClassName(compound: string): string {
  return COMPOUND_CLASSES[compound] ?? 'bg-muted text-muted-foreground ring-border'
}

export function formatLapTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds - minutes * 60

  if (minutes === 0) {
    return `${remaining.toFixed(3)}s`
  }

  return `${minutes}:${remaining.toFixed(3).padStart(6, '0')}`
}

export function formatRaceTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '—'
  }

  const minutes = Math.floor(seconds / 60)
  const remaining = seconds - minutes * 60

  return `${minutes}:${remaining.toFixed(1).padStart(4, '0')}`
}

export function formatStintRange(startLap: number, endLap: number): string {
  return `L${startLap}–L${endLap}`
}
