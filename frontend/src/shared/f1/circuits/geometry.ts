import type { ComponentProps, ComponentType } from 'react'

import type { CircuitId } from './catalog'

export type CircuitPoint = {
  x: number
  y: number
}

export type CircuitDefinition = {
  id: CircuitId
  name: string
  location: string
  viewBox: string
  path: string
  points: readonly CircuitPoint[]
  sectorSplits: readonly number[]
  aliases: readonly string[]
}

export type CircuitSvgProps = ComponentProps<'svg'>

export type CircuitSvgComponent = ComponentType<CircuitSvgProps> & {
  definition: CircuitDefinition
  id: CircuitId
  circuitName: string
  location: string
  viewBox: string
  path: string
  points: readonly CircuitPoint[]
  sectorSplits: readonly number[]
  aliases: readonly string[]
  Svg: CircuitSvgComponent
  Component: CircuitSvgComponent
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function midpoint(left: CircuitPoint, right: CircuitPoint): CircuitPoint {
  return {
    x: (left.x + right.x) / 2,
    y: (left.y + right.y) / 2,
  }
}

function smoothClosedPath(points: readonly CircuitPoint[]): string {
  const first = points[0]

  if (!first) {
    return ''
  }

  const last = points[points.length - 1]!
  const start = midpoint(last, first)
  const segments = points.map((current, index) => {
    const next = points[(index + 1) % points.length]!
    const end = midpoint(current, next)

    return `Q ${round(current.x)} ${round(current.y)} ${round(end.x)} ${round(end.y)}`
  })

  return `M ${round(start.x)} ${round(start.y)} ${segments.join(' ')} Z`
}

function segmentLength(left: CircuitPoint, right: CircuitPoint): number {
  return Math.hypot(right.x - left.x, right.y - left.y)
}

export function pointAtProgress(points: readonly CircuitPoint[], progress: number): CircuitPoint {
  const first = points[0]

  if (!first) {
    return { x: 0, y: 0 }
  }

  if (points.length === 1) {
    return first
  }

  const normalized = ((progress % 1) + 1) % 1
  const lengths = points.map((point, index) => {
    const next = points[(index + 1) % points.length]!
    return segmentLength(point, next)
  })
  const total = lengths.reduce((sum, length) => sum + length, 0)

  if (total === 0) {
    return first
  }

  let target = total * normalized

  for (let index = 0; index < points.length; index += 1) {
    const length = lengths[index]!

    if (target <= length) {
      const start = points[index]!
      const end = points[(index + 1) % points.length]!
      const ratio = length === 0 ? 0 : target / length

      return {
        x: start.x + (end.x - start.x) * ratio,
        y: start.y + (end.y - start.y) * ratio,
      }
    }

    target -= length
  }

  return first
}

const GENERIC_POINTS: readonly CircuitPoint[] = [
  { x: 140, y: 380 },
  { x: 280, y: 420 },
  { x: 520, y: 420 },
  { x: 660, y: 380 },
  { x: 720, y: 260 },
  { x: 660, y: 140 },
  { x: 520, y: 100 },
  { x: 280, y: 100 },
  { x: 140, y: 140 },
  { x: 80, y: 260 },
]

export const GENERIC_CIRCUIT: CircuitDefinition = {
  id: 'generic',
  name: 'Circuit',
  location: 'Approximate track layout',
  viewBox: '0 0 800 480',
  path: smoothClosedPath(GENERIC_POINTS),
  points: GENERIC_POINTS,
  sectorSplits: [0.33, 0.66],
  aliases: [],
}

function pathTokens(path: string): string[] {
  return path.match(/[A-Za-z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? []
}

function cubicPoint(
  start: CircuitPoint,
  control1: CircuitPoint,
  control2: CircuitPoint,
  end: CircuitPoint,
  t: number,
): CircuitPoint {
  const inverse = 1 - t
  const inverseSquared = inverse * inverse
  const tSquared = t * t

  return {
    x:
      inverseSquared * inverse * start.x +
      3 * inverseSquared * t * control1.x +
      3 * inverse * tSquared * control2.x +
      tSquared * t * end.x,
    y:
      inverseSquared * inverse * start.y +
      3 * inverseSquared * t * control1.y +
      3 * inverse * tSquared * control2.y +
      tSquared * t * end.y,
  }
}

function samplePath(path: string, curveSteps = 8): CircuitPoint[] {
  const tokens = pathTokens(path)
  const points: CircuitPoint[] = []
  let command = ''
  let current: CircuitPoint = { x: 0, y: 0 }
  let start: CircuitPoint = { x: 0, y: 0 }
  let index = 0

  function readNumber(): number {
    return Number(tokens[index++])
  }

  while (index < tokens.length) {
    const token = tokens[index]!

    if (/^[A-Za-z]$/.test(token)) {
      command = token
      index += 1
    }

    if (command === 'M') {
      current = { x: readNumber(), y: readNumber() }
      start = current
      points.push(current)
      command = 'L'
    } else if (command === 'L') {
      current = { x: readNumber(), y: readNumber() }
      points.push(current)
    } else if (command === 'C') {
      const control1 = { x: readNumber(), y: readNumber() }
      const control2 = { x: readNumber(), y: readNumber() }
      const end = { x: readNumber(), y: readNumber() }

      for (let step = 1; step <= curveSteps; step += 1) {
        points.push(cubicPoint(current, control1, control2, end, step / curveSteps))
      }

      current = end
    } else if (command === 'Z' || command === 'z') {
      points.push(start)
      current = start
    } else {
      index += 1
    }
  }

  return points.filter(
    (point, pointIndex) =>
      pointIndex === 0 ||
      point.x !== points[pointIndex - 1]!.x ||
      point.y !== points[pointIndex - 1]!.y,
  )
}

export function parseCircuitSvg(source: string): { viewBox: string; path: string } {
  const viewBox = /viewBox="([^"]+)"/.exec(source)?.[1] ?? '0 0 500 500'
  const path = /<path\b[^>]*\bd="([^"]+)"/.exec(source)?.[1]

  if (!path) {
    throw new Error('Circuit SVG must contain a path with a d attribute.')
  }

  return { viewBox, path }
}

export function circuitFromSvg(
  id: CircuitId,
  name: string,
  location: string,
  aliases: readonly string[],
  source: string,
  sectorSplits: readonly number[] = [0.33, 0.66],
): CircuitDefinition {
  const { viewBox, path } = parseCircuitSvg(source)

  return {
    id,
    name,
    location,
    viewBox,
    path,
    points: samplePath(path),
    sectorSplits,
    aliases,
  }
}
