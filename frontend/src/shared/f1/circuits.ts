export type CircuitId = 'monza' | 'spa' | 'generic'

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

const MONZA_POINTS: readonly CircuitPoint[] = [
  { x: 140, y: 398 },
  { x: 560, y: 398 },
  { x: 640, y: 395 },
  { x: 690, y: 378 },
  { x: 708, y: 350 },
  { x: 700, y: 326 },
  { x: 675, y: 316 },
  { x: 650, y: 322 },
  { x: 632, y: 303 },
  { x: 616, y: 270 },
  { x: 598, y: 225 },
  { x: 592, y: 185 },
  { x: 610, y: 150 },
  { x: 640, y: 132 },
  { x: 675, y: 125 },
  { x: 700, y: 108 },
  { x: 702, y: 82 },
  { x: 682, y: 62 },
  { x: 650, y: 56 },
  { x: 618, y: 68 },
  { x: 596, y: 95 },
  { x: 570, y: 116 },
  { x: 535, y: 124 },
  { x: 480, y: 126 },
  { x: 410, y: 126 },
  { x: 340, y: 126 },
  { x: 275, y: 126 },
  { x: 218, y: 126 },
  { x: 175, y: 118 },
  { x: 145, y: 100 },
  { x: 122, y: 82 },
  { x: 96, y: 80 },
  { x: 78, y: 98 },
  { x: 80, y: 124 },
  { x: 100, y: 146 },
  { x: 128, y: 160 },
  { x: 154, y: 178 },
  { x: 166, y: 204 },
  { x: 158, y: 232 },
  { x: 136, y: 254 },
  { x: 112, y: 280 },
  { x: 94, y: 312 },
  { x: 82, y: 348 },
  { x: 90, y: 378 },
  { x: 112, y: 394 },
]

const SPA_POINTS: readonly CircuitPoint[] = [
  { x: 150, y: 395 },
  { x: 520, y: 395 },
  { x: 610, y: 392 },
  { x: 675, y: 380 },
  { x: 708, y: 355 },
  { x: 714, y: 325 },
  { x: 695, y: 305 },
  { x: 662, y: 303 },
  { x: 632, y: 315 },
  { x: 606, y: 300 },
  { x: 586, y: 270 },
  { x: 570, y: 230 },
  { x: 560, y: 190 },
  { x: 565, y: 150 },
  { x: 585, y: 118 },
  { x: 620, y: 96 },
  { x: 660, y: 90 },
  { x: 696, y: 100 },
  { x: 716, y: 125 },
  { x: 714, y: 154 },
  { x: 690, y: 174 },
  { x: 658, y: 182 },
  { x: 625, y: 184 },
  { x: 590, y: 195 },
  { x: 552, y: 214 },
  { x: 512, y: 236 },
  { x: 472, y: 258 },
  { x: 432, y: 280 },
  { x: 392, y: 302 },
  { x: 350, y: 324 },
  { x: 310, y: 344 },
  { x: 272, y: 360 },
  { x: 240, y: 378 },
  { x: 220, y: 396 },
  { x: 230, y: 414 },
  { x: 260, y: 420 },
  { x: 292, y: 410 },
  { x: 310, y: 390 },
  { x: 310, y: 365 },
  { x: 292, y: 345 },
  { x: 260, y: 340 },
  { x: 225, y: 350 },
  { x: 195, y: 368 },
  { x: 170, y: 386 },
]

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
  monza: {
    id: 'monza',
    name: 'Monza',
    location: 'Autodromo Nazionale Monza, Italy',
    viewBox: '0 0 800 480',
    path: smoothClosedPath(MONZA_POINTS),
    points: MONZA_POINTS,
    sectorSplits: [0.33, 0.66],
  },
  spa: {
    id: 'spa',
    name: 'Spa-Francorchamps',
    location: 'Circuit de Spa-Francorchamps, Belgium',
    viewBox: '0 0 800 480',
    path: smoothClosedPath(SPA_POINTS),
    points: SPA_POINTS,
    sectorSplits: [0.33, 0.66],
  },
  generic: {
    id: 'generic',
    name: 'Circuit',
    location: 'Generic track map',
    viewBox: '0 0 800 480',
    path: smoothClosedPath(GENERIC_POINTS),
    points: GENERIC_POINTS,
    sectorSplits: [0.33, 0.66],
  },
} satisfies Record<CircuitId, CircuitDefinition>

export function getCircuit(name: string | null | undefined): CircuitDefinition {
  const normalized = name?.trim().toLowerCase() ?? ''

  if (normalized.includes('monza')) {
    return CIRCUITS.monza
  }

  if (normalized.includes('spa')) {
    return CIRCUITS.spa
  }

  return CIRCUITS.generic
}
