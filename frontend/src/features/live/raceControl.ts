import type { LiveEvent } from './useLiveStream'

export type RaceControlGroupId = 'flags' | 'safety-car' | 'investigations' | 'other' | 'session'

export type RaceControlGroup = {
  id: RaceControlGroupId
  label: string
  events: LiveEvent[]
}

export const RACE_CONTROL_GROUP_LABELS: Record<RaceControlGroupId, string> = {
  flags: 'Flags',
  'safety-car': 'Safety car / VSC',
  investigations: 'Investigations',
  other: 'Other race control',
  session: 'Session',
}

const GROUP_ORDER: RaceControlGroupId[] = [
  'flags',
  'safety-car',
  'investigations',
  'other',
  'session',
]

export function liveEventKey(event: Pick<LiveEvent, 'cursor' | 'eventKey'>): string {
  return event.eventKey ?? `cursor:${event.cursor}`
}

export function raceControlGroupFor(event: LiveEvent): RaceControlGroupId {
  const message = (event.message ?? '').toUpperCase()
  const category = (event.category ?? '').toLowerCase()
  const flag = (event.flag ?? '').toUpperCase()

  if (
    category === 'flag' ||
    flag !== '' ||
    message.includes('FLAG') ||
    message.includes('DOUBLE YELLOW')
  ) {
    return 'flags'
  }

  if (category.includes('safety') || message.includes('SAFETY CAR') || message.includes('VSC')) {
    return 'safety-car'
  }

  if (
    message.includes('UNDER INVESTIGATION') ||
    message.includes('NOTED') ||
    message.includes('INVESTIGATION')
  ) {
    return 'investigations'
  }

  if (category.includes('session') || message.startsWith('SESSION ')) {
    return 'session'
  }

  return 'other'
}

export function groupRaceControlEvents(events: LiveEvent[]): RaceControlGroup[] {
  const buckets = new Map<RaceControlGroupId, LiveEvent[]>()

  for (const event of events) {
    const id = raceControlGroupFor(event)
    const bucket = buckets.get(id)
    if (bucket) {
      bucket.push(event)
    } else {
      buckets.set(id, [event])
    }
  }

  return GROUP_ORDER.flatMap((id) => {
    const groupEvents = buckets.get(id)
    if (!groupEvents || groupEvents.length === 0) {
      return []
    }

    return [{ id, label: RACE_CONTROL_GROUP_LABELS[id], events: groupEvents }]
  })
}
