# Circuit maps

`frontend/src/shared/f1/circuits.ts` provides the generic track shape used by
the live timing page. The selected race name is rendered from the race context
or live session; the map module does not hardcode any circuit or event.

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
- `getCircuit(name)` currently returns the generic definition for every name.
  The component displays the supplied `circuitName` (falling back to the
  definition name), so the label stays race-specific while the geometry stays
  generic.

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

## Adding a circuit outline

Adding a custom outline is a data-only change:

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
