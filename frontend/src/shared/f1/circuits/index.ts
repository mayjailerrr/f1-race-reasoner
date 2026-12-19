import { createElement } from 'react'

import { CIRCUIT_CATALOG, type CircuitId } from './catalog'
import { CircuitSvgView } from './CircuitSvg'
import {
  buildSpeedProfile,
  circuitFromSvg,
  GENERIC_CIRCUIT,
  lapProgressAt,
  pointAtProgress,
  progressAtElapsed,
  type CircuitDefinition,
  type CircuitSvgComponent,
  type CircuitSvgProps,
} from './geometry'

const SVG_SOURCES = import.meta.glob<string>('./*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})

function createCircuitComponent(definition: CircuitDefinition): CircuitSvgComponent {
  const component = ((props: CircuitSvgProps) =>
    createElement(CircuitSvgView, { ...props, definition })) as CircuitSvgComponent

  component.displayName = `CircuitSvg(${definition.id})`
  component.id = definition.id
  component.circuitName = definition.name
  component.location = definition.location
  component.viewBox = definition.viewBox
  component.path = definition.path
  component.points = definition.points
  component.sectorSplits = definition.sectorSplits
  component.aliases = definition.aliases
  component.definition = definition
  component.Svg = component
  component.Component = component

  return component
}

function buildCatalog(): CircuitSvgComponent[] {
  return CIRCUIT_CATALOG.map((entry) => {
    const source = SVG_SOURCES[`./${entry.id}.svg`]

    if (!source) {
      throw new Error(`Missing circuit SVG for "${entry.id}".`)
    }

    return createCircuitComponent(
      circuitFromSvg(entry.id, entry.name, entry.location, entry.aliases, source),
    )
  })
}

const FALLBACK = createCircuitComponent(GENERIC_CIRCUIT)
const CATALOG_COMPONENTS = buildCatalog()

function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const CIRCUITS_BY_KEY = new Map<string, CircuitSvgComponent>()

for (const circuit of [...CATALOG_COMPONENTS, FALLBACK]) {
  for (const key of [circuit.id, circuit.circuitName, ...circuit.aliases]) {
    const normalized = normalize(key)

    if (normalized && !CIRCUITS_BY_KEY.has(normalized)) {
      CIRCUITS_BY_KEY.set(normalized, circuit)
    }
  }
}

export function getCircuitMap(circuitId: string | null | undefined): CircuitSvgComponent {
  if (!circuitId) {
    return FALLBACK
  }

  return CIRCUITS_BY_KEY.get(normalize(circuitId)) ?? FALLBACK
}

export function useCircuitMap(circuitId: string | null | undefined): CircuitSvgComponent {
  return getCircuitMap(circuitId)
}

export function getCircuit(circuitId?: string | null): CircuitSvgComponent {
  return getCircuitMap(circuitId)
}

export const CIRCUITS = Object.fromEntries(
  [...CATALOG_COMPONENTS, FALLBACK].map((circuit) => [circuit.id, circuit]),
) as Record<CircuitId, CircuitSvgComponent>

export { buildSpeedProfile, CIRCUIT_CATALOG, lapProgressAt, pointAtProgress, progressAtElapsed }
export type { CircuitCatalogEntry } from './catalog'
export type {
  CircuitDefinition,
  CircuitPoint,
  CircuitSpeedProfile,
  CircuitSvgComponent,
  CircuitSvgProps,
} from './geometry'
export type { CircuitId }
