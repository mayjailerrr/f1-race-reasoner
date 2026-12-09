import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  CIRCUITS,
  getCircuit,
  pointAtProgress,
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
})
