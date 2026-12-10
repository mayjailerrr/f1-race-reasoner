import {
  conditionAtLap,
  weatherConditionFromMessage,
  type WeatherCondition,
  type WeatherTimelineEntry,
} from '@/shared/f1/weather'
import type { LiveWeather } from './hooks'
import type { LiveEvent } from './useLiveStream'

/**
 * Replay the weather-related race-control messages into a run list. The
 * timeline starts dry on lap 1, applies each weather message in lap order,
 * and finally reconciles the result with the current weather reported by the
 * timing board.
 */
export function buildLiveWeatherTimeline(
  events: LiveEvent[],
  current: LiveWeather | null,
  currentLap: number | null,
): WeatherTimelineEntry[] {
  const totalLaps = Math.max(currentLap ?? 1, 1)
  const changes = events
    .map((event) => ({
      lap: event.lap ?? 0,
      condition: weatherConditionFromMessage(event.message),
    }))
    .filter(
      (entry): entry is { lap: number; condition: WeatherCondition } =>
        entry.lap >= 1 && entry.condition !== null,
    )
    .sort((left, right) => left.lap - right.lap)

  const entries: WeatherTimelineEntry[] = [{ lap: 1, condition: 'dry' }]

  for (const change of changes) {
    if (conditionAtLap(entries, change.lap) !== change.condition) {
      entries.push({ lap: Math.min(change.lap, totalLaps), condition: change.condition })
    }
  }

  if (current) {
    const lap = Math.min(Math.max(current.lap, 1), totalLaps)

    if (conditionAtLap(entries, lap) !== current.condition) {
      entries.push({ lap, condition: current.condition })
    }
  }

  return entries
}
