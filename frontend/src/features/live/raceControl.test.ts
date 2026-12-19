import { describe, expect, it } from 'vitest'

import { groupRaceControlEvents, raceControlGroupFor } from './raceControl'
import type { LiveEvent } from './useLiveStream'

function event(overrides: Partial<LiveEvent>): LiveEvent {
  return {
    cursor: 1,
    eventKey: 'e1',
    date: '2024-09-01T13:06:00+00:00',
    driver: null,
    driverNumber: null,
    lap: 1,
    category: 'RaceControl',
    flag: null,
    scope: 'Track',
    sector: null,
    message: null,
    ...overrides,
  }
}

describe('raceControlGroupFor', () => {
  it('classifies flags, SC/VSC, investigations, sessions, and other events', () => {
    expect(
      raceControlGroupFor(event({ category: 'Flag', flag: 'YELLOW', message: 'YELLOW FLAG' })),
    ).toBe('flags')
    expect(raceControlGroupFor(event({ message: 'DOUBLE YELLOW IN SECTOR 1' }))).toBe('flags')
    expect(raceControlGroupFor(event({ message: 'SAFETY CAR DEPLOYED' }))).toBe('safety-car')
    expect(raceControlGroupFor(event({ message: 'VSC DELTA 0.8' }))).toBe('safety-car')
    expect(raceControlGroupFor(event({ message: 'UNDER INVESTIGATION' }))).toBe('investigations')
    expect(raceControlGroupFor(event({ message: 'NOTED' }))).toBe('investigations')
    expect(
      raceControlGroupFor(event({ category: 'SessionStatus', message: 'SESSION FINISHED' })),
    ).toBe('session')
    expect(raceControlGroupFor(event({ message: 'TIME PENALTY 5 SECONDS' }))).toBe('other')
  })
})

describe('groupRaceControlEvents', () => {
  it('groups in display order and omits empty groups', () => {
    const groups = groupRaceControlEvents([
      event({ cursor: 4, eventKey: 'e4', message: 'TIME PENALTY 5 SECONDS' }),
      event({ cursor: 3, eventKey: 'e3', message: 'NOTED' }),
      event({ cursor: 2, eventKey: 'e2', message: 'VIRTUAL SAFETY CAR DEPLOYED' }),
      event({ cursor: 1, eventKey: 'e1', category: 'Flag', message: 'RED FLAG' }),
    ])

    expect(groups.map((group) => group.label)).toEqual([
      'Flags',
      'Safety car / VSC',
      'Investigations',
      'Other race control',
    ])
    expect(groups[0]?.events.map((item) => item.eventKey)).toEqual(['e1'])
    expect(groups[1]?.events.map((item) => item.eventKey)).toEqual(['e2'])
    expect(groups[2]?.events.map((item) => item.eventKey)).toEqual(['e3'])
    expect(groups[3]?.events.map((item) => item.eventKey)).toEqual(['e4'])
  })
})
