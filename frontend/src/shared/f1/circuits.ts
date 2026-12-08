export type CircuitId = 'generic'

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

export const CIRCUITS = {
  generic: {
    id: 'generic',
    name: 'Circuit',
    location: 'Approximate track layout',
    viewBox: '0 0 800 480',
    path: smoothClosedPath(GENERIC_POINTS),
    points: GENERIC_POINTS,
    sectorSplits: [0.33, 0.66],
  },
} satisfies Record<CircuitId, CircuitDefinition>

export function getCircuit(_name?: string | null): CircuitDefinition {
  void _name
  return CIRCUITS.generic
}
