import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  CIRCUITS,
  buildSpeedProfile,
  getCircuit,
  pointAtProgress,
  progressAtElapsed,
  useCircuitMap,
  type CircuitSvgComponent,
} from './circuits'

function CircuitHarness({ circuitId }: { circuitId: string | null }) {
  const CircuitSvg = useCircuitMap(circuitId)
  return createElement(CircuitSvg)
}

describe('circuits', () => {
  it('resolves a known circuit by id, name, and alias', () => {
    expect(getCircuit('monza').id).toBe('monza')
    expect(getCircuit('Monza').id).toBe('monza')
    expect(getCircuit('Autodromo Nazionale Monza').id).toBe('monza')
  })

  it('uses the generic fallback for unknown circuit names', () => {
    expect(getCircuit('Any circuit').id).toBe('generic')
    expect(getCircuit('Another circuit').id).toBe('generic')
    expect(getCircuit('Somewhere else').id).toBe('generic')
    expect(getCircuit(null).id).toBe('generic')
  })

  it('renders the Monza SVG from the hook', () => {
    render(createElement(CircuitHarness, { circuitId: 'monza' }))

    const svg = screen.getByTestId('circuit-svg-monza')
    expect(svg).toHaveAttribute('data-circuit', 'monza')
    expect(svg).not.toHaveAttribute('data-fallback')
    expect(svg.querySelector('path')).toHaveAttribute('d', CIRCUITS.monza.path)
  })

  it('renders the generic fallback SVG from the hook', () => {
    render(createElement(CircuitHarness, { circuitId: 'not-a-real-circuit' }))

    const svg = screen.getByTestId('circuit-svg-generic')
    expect(svg).toHaveAttribute('data-circuit', 'generic')
    expect(svg).toHaveAttribute('data-fallback', 'true')
  })

  it('builds closed SVG paths and sampled centre lines for every circuit', () => {
    for (const circuit of Object.values(CIRCUITS) as CircuitSvgComponent[]) {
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

  it('builds a speed profile that slows cars through corners', () => {
    const profile = buildSpeedProfile([
      { x: 0, y: 0 },
      { x: 800, y: 0 },
      { x: 1000, y: 100 },
      { x: 800, y: 200 },
      { x: 0, y: 200 },
    ])
    const pace = profile.segmentTimes.map((time, index) => time / profile.lengths[index]!)

    expect(profile.totalLength).toBeGreaterThan(0)
    expect(profile.totalTime).toBeGreaterThan(0)
    expect(Math.max(...pace)).toBeGreaterThan(Math.min(...pace))
    expect(Math.max(...pace) / Math.min(...pace)).toBeGreaterThan(1.2)
  })

  it('wraps elapsed fraction to track progress and warps time in corners', () => {
    const profile = buildSpeedProfile([
      { x: 0, y: 0 },
      { x: 800, y: 0 },
      { x: 1000, y: 100 },
      { x: 800, y: 200 },
      { x: 0, y: 200 },
    ])

    expect(progressAtElapsed(profile, 0)).toBe(0)
    expect(progressAtElapsed(profile, 1)).toBe(0)
    expect(progressAtElapsed(profile, 1.25)).toBeCloseTo(progressAtElapsed(profile, 0.25))

    const quarter = progressAtElapsed(profile, 0.25)
    const halfway = progressAtElapsed(profile, 0.5)
    const threeQuarters = progressAtElapsed(profile, 0.75)

    expect(quarter).toBeGreaterThan(0)
    expect(quarter).toBeLessThan(halfway)
    expect(halfway).toBeLessThan(threeQuarters)
    expect(threeQuarters).toBeLessThan(1)
    expect(Math.abs(halfway - 0.5)).toBeGreaterThan(0.005)
  })
})
