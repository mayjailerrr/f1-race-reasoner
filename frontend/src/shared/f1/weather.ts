import type { CompoundId } from './compounds'

export type WeatherCondition = 'dry' | 'intermediate' | 'wet'

export type WeatherTimelineEntry = {
  lap: number
  condition: WeatherCondition
}

export type WeatherRun = {
  condition: WeatherCondition
  startLap: number
  endLap: number
  laps: number
}

export const WEATHER_LABELS: Record<WeatherCondition, string> = {
  dry: 'Dry',
  intermediate: 'Intermediate',
  wet: 'Wet',
}

export const WEATHER_DESCRIPTIONS: Record<WeatherCondition, string> = {
  dry: 'A dry track. Slicks have the most grip.',
  intermediate: 'A damp or drying track. Intermediate tyres bridge the gap.',
  wet: 'Standing water. Full wet tyres have the most grip; slicks lose a lot of time.',
}

export const DRY_COMPOUNDS: ReadonlyArray<CompoundId> = ['soft', 'medium', 'hard']
export const WET_COMPOUNDS: ReadonlyArray<CompoundId> = ['intermediate', 'wet']
export const ALL_COMPOUNDS: ReadonlyArray<CompoundId> = [...DRY_COMPOUNDS, ...WET_COMPOUNDS]

/**
 * Approximate lap-time loss, in seconds, when a compound runs outside its
 * weather family. Mirrors the pace bands in `data/tyre_pace.pl`: tyre choice
 * is never illegal, it just costs a lot of race time.
 */
const OFF_FAMILY_TIME_LOSS: Record<WeatherCondition, Partial<Record<CompoundId, number>>> = {
  dry: { intermediate: 5, wet: 13 },
  intermediate: { soft: 7, medium: 8, hard: 9 },
  wet: { soft: 10, medium: 11, hard: 12 },
}

const CONDITION_LABELS: Record<WeatherCondition, string> = {
  dry: 'dry',
  intermediate: 'intermediate',
  wet: 'wet',
}

export function normalizeWeatherCondition(value: unknown): WeatherCondition {
  if (value === 'dry' || value === 'intermediate' || value === 'wet') {
    return value
  }

  // `mixed` describes a changing track. Treat it as the transitional state
  // so the badge can still communicate that slicks are not guaranteed.
  if (value === 'mixed') {
    return 'intermediate'
  }

  return 'dry'
}

export function conditionAtLap(
  entries: ReadonlyArray<WeatherTimelineEntry>,
  lap: number,
  fallback: WeatherCondition = 'dry',
): WeatherCondition {
  if (entries.length === 0) {
    return fallback
  }

  const sorted = [...entries].sort((left, right) => left.lap - right.lap)
  let condition = sorted[0]!.condition

  for (const entry of sorted) {
    if (entry.lap > lap) {
      break
    }
    condition = entry.condition
  }

  return condition
}

export function groupWeatherRuns(
  entries: ReadonlyArray<WeatherTimelineEntry>,
  totalLaps?: number,
): WeatherRun[] {
  const sorted = entries
    .filter((entry) => Number.isInteger(entry.lap) && entry.lap >= 1)
    .slice()
    .sort((left, right) => left.lap - right.lap)

  if (sorted.length === 0) {
    return []
  }

  const changes = sorted.filter(
    (entry, index) => index === 0 || entry.condition !== sorted[index - 1]!.condition,
  )

  return changes.map((entry, index) => {
    const next = changes[index + 1]
    const startLap = entry.lap
    const endLap = next ? next.lap - 1 : Math.max(entry.lap, totalLaps ?? entry.lap)

    return {
      condition: entry.condition,
      startLap,
      endLap,
      laps: endLap - startLap + 1,
    }
  })
}

export function compoundOffFamilyLoss(
  compound: CompoundId,
  condition: WeatherCondition,
): number | null {
  return OFF_FAMILY_TIME_LOSS[condition][compound] ?? null
}

export function compoundWeatherWarning(
  compound: CompoundId,
  condition: WeatherCondition,
): string | null {
  const loss = compoundOffFamilyLoss(compound, condition)

  if (loss === null) {
    return null
  }

  return `about ${loss} s/lap slower on a ${CONDITION_LABELS[condition]} track`
}

const DRY_MESSAGES = ['TRACK SURFACE: DRY', 'TRACK DRY', 'TRACK IS DRY', 'DRYING']
const WET_MESSAGES = ['TRACK SURFACE: WET', 'TRACK WET', 'WET TRACK', 'TRACK IS WET', 'RAIN']
const INTERMEDIATE_MESSAGES = ['TRACK SURFACE: DAMP', 'TRACK DAMP', 'DAMP', 'INTERMEDIATE']

export function weatherConditionFromMessage(
  message: string | null | undefined,
): WeatherCondition | null {
  if (!message) {
    return null
  }

  const upper = message.toUpperCase()

  if (DRY_MESSAGES.some((needle) => upper.includes(needle))) {
    return 'dry'
  }

  if (WET_MESSAGES.some((needle) => upper.includes(needle))) {
    return 'wet'
  }

  if (INTERMEDIATE_MESSAGES.some((needle) => upper.includes(needle))) {
    return 'intermediate'
  }

  return null
}
