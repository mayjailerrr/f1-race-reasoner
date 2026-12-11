import { compoundName } from '@/shared/f1/compounds'
import type { ResponseCompound } from './hooks'

export function compoundLabel(compound: ResponseCompound): string {
  return compoundName(compound)
}

export function strategyLabel(strategy: ResponseCompound[]): string {
  return strategy.map(compoundLabel).join(' → ')
}

export function strategyKey(strategy: ResponseCompound[]): string {
  return strategy.join('>')
}

export function formatRaceTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '—'
  }

  const minutes = Math.floor(seconds / 60)
  const remaining = seconds - minutes * 60

  return `${minutes}:${remaining.toFixed(1).padStart(4, '0')}`
}
