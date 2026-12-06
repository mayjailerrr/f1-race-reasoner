export function titleCase(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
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
