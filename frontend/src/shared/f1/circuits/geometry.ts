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

export type CircuitSpeedProfile = {
  points: readonly CircuitPoint[]
  lengths: readonly number[]
  segmentTimes: readonly number[]
  totalLength: number
  totalTime: number
}

function cornerSpeed(turn: number): number {
  const sharpness = Math.min(1, Math.abs(turn) / Math.PI)
  return 1 / (1 + 3 * sharpness * sharpness)
}

function turnAngle(previous: CircuitPoint, current: CircuitPoint, next: CircuitPoint): number {
  const incomingX = current.x - previous.x
  const incomingY = current.y - previous.y
  const outgoingX = next.x - current.x
  const outgoingY = next.y - current.y
  const incomingLength = Math.hypot(incomingX, incomingY)
  const outgoingLength = Math.hypot(outgoingX, outgoingY)

  if (incomingLength === 0 || outgoingLength === 0) {
    return 0
  }

  const cosine = (incomingX * outgoingX + incomingY * outgoingY) / (incomingLength * outgoingLength)
  return Math.acos(Math.max(-1, Math.min(1, cosine)))
}

export function buildSpeedProfile(points: readonly CircuitPoint[]): CircuitSpeedProfile {
  if (points.length < 2) {
    return { points, lengths: [], segmentTimes: [], totalLength: 0, totalTime: 0 }
  }

  const lengths = points.map((point, index) =>
    segmentLength(point, points[(index + 1) % points.length]!),
  )
  const speeds = points.map((point, index) =>
    cornerSpeed(
      turnAngle(
        points[(index - 1 + points.length) % points.length]!,
        point,
        points[(index + 1) % points.length]!,
      ),
    ),
  )
  const segmentTimes = lengths.map((length, index) => {
    const averageSpeed = (speeds[index]! + speeds[(index + 1) % points.length]!) / 2
    return length / averageSpeed
  })
  const totalLength = lengths.reduce((sum, length) => sum + length, 0)
  const totalTime = segmentTimes.reduce((sum, time) => sum + time, 0)

  return { points, lengths, segmentTimes, totalLength, totalTime }
}

export function progressAtElapsed(profile: CircuitSpeedProfile, elapsed: number): number {
  if (profile.totalLength === 0 || profile.totalTime === 0) {
    return 0
  }

  const normalized = ((elapsed % 1) + 1) % 1

  if (normalized === 0) {
    return 0
  }

  let remainingTime = profile.totalTime * normalized
  let travelled = 0

  for (let index = 0; index < profile.lengths.length; index += 1) {
    const segmentTime = profile.segmentTimes[index]!
    const length = profile.lengths[index]!

    if (remainingTime <= segmentTime || index === profile.lengths.length - 1) {
      const ratio = segmentTime === 0 ? 0 : remainingTime / segmentTime
      return (travelled + length * Math.max(0, Math.min(1, ratio))) / profile.totalLength
    }

    remainingTime -= segmentTime
    travelled += length
  }

  return 0
}

export function lapProgressAt(
  driver: { lapStartedAt?: string | null; lapDuration?: number | null },
  simNowMs: number | null,
  sessionStartMs: number | null,
): number | null {
  if (simNowMs === null || sessionStartMs === null || !driver.lapStartedAt) {
    return null
  }

  const startedAtMs = Date.parse(driver.lapStartedAt)
  const durationMs = (driver.lapDuration ?? Number.NaN) * 1000

  if (!Number.isFinite(startedAtMs) || !Number.isFinite(durationMs) || durationMs <= 0) {
    return null
  }

  const elapsed = sessionStartMs + simNowMs - startedAtMs
  return Math.max(0, Math.min(1, elapsed / durationMs))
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
