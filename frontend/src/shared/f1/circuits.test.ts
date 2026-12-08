import { describe, expect, it } from 'vitest'

import { CIRCUITS, getCircuit, pointAtProgress } from './circuits'

describe('circuits', () => {
  it('uses the generic map for every circuit name', () => {
    expect(getCircuit('Any circuit').id).toBe('generic')
    expect(getCircuit('Another circuit').id).toBe('generic')
    expect(getCircuit('Somewhere else').id).toBe('generic')
    expect(getCircuit(null).id).toBe('generic')
  })

  it('builds closed SVG paths for every circuit', () => {
    for (const circuit of Object.values(CIRCUITS)) {
      expect(circuit.path).toMatch(/^M .+ Z$/)
      expect(circuit.points.length).toBeGreaterThan(2)
    }
  })

  it('interpolates points around the track and wraps progress', () => {
    const points = CIRCUITS.generic.points
    const start = pointAtProgress(points, 0)
    const halfway = pointAtProgress(points, 0.5)
    const wrapped = pointAtProgress(points, 1.5)

    expect(start).toEqual(points[0])
    expect(halfway).not.toEqual(start)
    expect(wrapped.x).toBeCloseTo(halfway.x)
    expect(wrapped.y).toBeCloseTo(halfway.y)
  })
})
