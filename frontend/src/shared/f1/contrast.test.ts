import { describe, expect, it } from 'vitest'

import { seasonTeams } from '@/test/roster-fixtures'
import { COMPOUNDS } from './compounds'
import { readableTextColor, toTeamTheme } from './roster'

const HEX_BY_CLASS: Record<string, string> = {
  'bg-red-600': '#dc2626',
  'bg-amber-400': '#fbbf24',
  'bg-zinc-200': '#e4e4e7',
  'bg-emerald-500': '#10b981',
  'bg-blue-600': '#2563eb',
  'text-white': '#ffffff',
  'text-zinc-950': '#09090b',
}

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map(
    (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  )
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )

  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background))
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background))

  return (lighter + 0.05) / (darker + 0.05)
}

function hexFor(className: string): string {
  const hex = HEX_BY_CLASS[className]

  if (!hex) {
    throw new Error(`Missing contrast fixture for Tailwind class: ${className}`)
  }

  return hex
}

describe('team color contrast', () => {
  it.each(seasonTeams.map((team) => toTeamTheme(team, team.team)))(
    '$name number badge text meets 4.5:1',
    ({ primary, onPrimary }) => {
      expect(readableTextColor(primary)).toBe(onPrimary)
      expect(contrastRatio(onPrimary, primary)).toBeGreaterThanOrEqual(4.5)
    },
  )
})

describe('compound badge contrast', () => {
  it.each(Object.values(COMPOUNDS))('$name tyre letter meets 4.5:1', ({ text, bg }) => {
    expect(contrastRatio(hexFor(text), hexFor(bg))).toBeGreaterThanOrEqual(4.5)
  })
})
