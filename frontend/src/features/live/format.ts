export { formatLapTime, titleCase } from '@/features/race/format'
export { penaltyLabel } from '@/features/explain/format'

export function formatGap(gap: number | null | undefined, position: number | null): string {
  if (position === 1) {
    return 'Leader'
  }

  if (typeof gap !== 'number' || !Number.isFinite(gap) || gap <= 0) {
    return '—'
  }

  return `+${gap.toFixed(3)}s`
}

export function formatSessionDate(value: string | null): string {
  if (!value) {
    return '—'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatSessionRange(start: string | null, end: string | null): string {
  if (!start && !end) {
    return '—'
  }

  if (!end || start === end) {
    return formatSessionDate(start)
  }

  return `${formatSessionDate(start)} – ${formatSessionDate(end)}`
}
