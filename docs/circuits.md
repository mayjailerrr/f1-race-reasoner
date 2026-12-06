# Circuit maps

`frontend/src/shared/f1/circuits.ts` is the single source of truth for the
circuit shapes used by the live timing page. It contains the Monza and
Spa-Francorchamps layouts from the replay fixtures, plus a `generic` fallback
for any other circuit name. The repository currently has two replay fixtures;
the fallback keeps the map useful when a third circuit is added without a
custom outline.

## Data model

Each circuit is a `CircuitDefinition`:

```ts
type CircuitDefinition = {
  id: CircuitId
  name: string
  location: string
  viewBox: string
  path: string
  points: readonly { x: number; y: number }[]
  sectorSplits: readonly number[]
}
```

- `points` is the centreline of the track in SVG view-box coordinates. It is
  the only geometry that needs to be edited by hand.
- `path` is generated from `points` by a closed Catmull-Rom-style midpoint
  smoothing helper. It is a normal SVG path string, so no external track image
  is required and the map has no network dependency.
- `sectorSplits` are decorative progress values (0–1) that mark the two sector
  boundaries on the rendered track.
- `getCircuit(name)` matches case-insensitively on `monza` and `spa` (including
  `Spa-Francorchamps`) and falls back to `generic`.

## How driver dots move

`CircuitMap` receives one entry per driver with a `progress` value between
`0` and `1`. `pointAtProgress(points, progress)` walks the cumulative length of
the centreline and interpolates a point on the matching segment. A progress of
`0` or `1` is the start/finish area; values wrap automatically.

The live page currently derives progress from the timing-board running order:
the leader starts near the start/finish line and the remaining drivers are
spaced around the lap. This is intentionally a simplified "progress along the
track" model, labelled as approximate in the UI. It is not telemetry and does
not claim to show the exact physical gap between cars. A later version can
replace the progress calculation with sector or GPS data without changing the
component API.

## Adding a new circuit

Adding a circuit is a data-only change:

1. Add the identifier to `CircuitId`.
2. Add a `readonly CircuitPoint[]` array with the centreline points in the
   `0 0 800 480` view box. Keep the array ordered in the direction of travel
   and keep the start/finish point first.
3. Add the circuit to `CIRCUITS` with a human-readable name, location,
   `viewBox`, generated `path`, the same `points`, and sector splits.
4. Extend `getCircuit` with the circuit's session name or an alias (for
   example, `circuitShortName` from the replay fixture).
5. Add a Vitest case in `frontend/src/shared/f1/circuits.test.ts` if the new
   name needs an explicit alias check.

Example:

```ts
const EXAMPLE_POINTS: readonly CircuitPoint[] = [
  { x: 140, y: 380 },
  { x: 660, y: 380 },
  { x: 720, y: 260 },
  { x: 660, y: 140 },
  { x: 140, y: 140 },
  { x: 80, y: 260 },
]

export const CIRCUITS = {
  // ...
  example: {
    id: 'example',
    name: 'Example Circuit',
    location: 'Example, Country',
    viewBox: '0 0 800 480',
    path: smoothClosedPath(EXAMPLE_POINTS),
    points: EXAMPLE_POINTS,
    sectorSplits: [0.33, 0.66],
  },
} satisfies Record<CircuitId, CircuitDefinition>
```

Then extend the name matching:

```ts
if (normalized.includes('example')) {
  return CIRCUITS.example
}
```

No backend, API, or replay-fixture change is required for the map itself. If a
new circuit should also appear in replay mode, add its replay fixture through
the existing replay ingestion flow.

## Verification

- `npx vitest run src/shared/f1/circuits.test.ts`
- `npx vitest run src/shared/components/f1/CircuitMap.test.tsx`
- `npx vitest run src/features/race/LapChart.test.tsx`
- `npm --prefix frontend run check`
- `npm --prefix frontend run lint`
- `npm --prefix frontend run build`

The accessibility expectations for both the map and the lap chart are recorded
in `docs/a11y.md`.
