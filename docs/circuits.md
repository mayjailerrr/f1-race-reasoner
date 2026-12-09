# Circuit maps

`frontend/src/shared/f1/circuits/` contains the current-season circuit SVGs,
the data catalog that maps race names to those SVGs, and the
`useCircuitMap(circuitId)` hook used by `CircuitMap`.

The map is data-driven: adding a circuit means adding one SVG file and one
catalog entry. No component or type changes are required.

## Data model

Each entry in `frontend/src/shared/f1/circuits/catalog.ts` is a
`CircuitCatalogEntry`:

```ts
type CircuitCatalogEntry = {
  id: string
  name: string
  location: string
  aliases: readonly string[]
  sourceLayout: string
}
```

The `id` is the SVG filename (`monza` loads `monza.svg`) and is also the
primary lookup key. `aliases` accepts the names used by replay fixtures,
Jolpica, OpenF1, and the race-context UI. `sourceLayout` records the original
filename from the upstream SVG repository for attribution and later updates.

At runtime the catalog is joined with `import.meta.glob('./*.svg', { query:
'?raw' })`. Each SVG's `viewBox` and path `d` are parsed once, then rendered as
React `<path>` elements with `currentColor`, so the same asset works with the
theme and driver overlays.

`useCircuitMap(circuitId)` returns a React SVG component. The component also
exposes its `definition` and geometry (`id`, `circuitName`, `location`,
`viewBox`, `path`, `points`, `sectorSplits`, `aliases`) for `CircuitMap`. An
unknown or empty id returns the generic fallback component (`id: "generic"`).

## Current season

The catalog covers the 24 circuits of the 2024 season:

| Circuit id | Upstream layout |
| --- | --- |
| `bahrain` | `bahrain-1` |
| `jeddah` | `jeddah-1` |
| `albert_park` | `melbourne-2` |
| `suzuka` | `suzuka-2` |
| `shanghai` | `shanghai-1` |
| `miami` | `miami-1` |
| `imola` | `imola-3` |
| `monaco` | `monaco-6` |
| `villeneuve` | `montreal-6` |
| `catalunya` | `catalunya-6` |
| `red_bull_ring` | `spielberg-3` |
| `silverstone` | `silverstone-8` |
| `hungaroring` | `hungaroring-3` |
| `spa` | `spa-francorchamps-4` |
| `zandvoort` | `zandvoort-5` |
| `monza` | `monza-7` |
| `baku` | `baku-1` |
| `marina_bay` | `marina-bay-4` |
| `americas` | `austin-1` |
| `rodriguez` | `mexico-city-3` |
| `interlagos` | `interlagos-2` |
| `vegas` | `las-vegas-1` |
| `losail` | `lusail-1` |
| `yas_marina` | `yas-marina-2` |

## Attribution

The SVG path data comes from
[julesr0y/f1-circuits-svg](https://github.com/julesr0y/f1-circuits-svg),
licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The upstream
`circuits/minimal/black/` files are used. They are renamed to the circuit ids
above; the path data and 500×500 view boxes are otherwise unchanged.

If the circuit set is updated, keep this attribution and update the
`sourceLayout` column when the upstream layout changes.

## Adding or updating a circuit

Adding a circuit is a two-step data-only change:

1. Drop the SVG at `frontend/src/shared/f1/circuits/<id>.svg`. Use a single
   path with `M`, `L`, `C`, and `Z` commands and a `viewBox` attribute. The
   upstream 500×500 minimal files are the expected shape.
2. Add one entry to `CIRCUIT_CATALOG` in
   `frontend/src/shared/f1/circuits/catalog.ts` with the same `id`, a display
   `name`, `location`, the race aliases, and the upstream `sourceLayout`.

The `CircuitId` type and the runtime lookup are derived from the catalog, and
`import.meta.glob` discovers the new SVG automatically. Keep the generic
fallback in `geometry.ts` unchanged.

If the circuit is replaced by a new layout in a later season, update the SVG
and its `sourceLayout`; the catalog id and aliases can stay stable. If a new
id is needed, add it as a new entry and keep the old one only if replay
fixtures still reference it.

## How driver dots move

`CircuitMap` receives one entry per driver with a `progress` value between
`0` and `1`. `pointAtProgress(points, progress)` walks the sampled centreline
from the SVG path and interpolates a point on the matching segment. A progress
of `0` or `1` is the start/finish area; values wrap automatically.

The live page derives progress from the timing-board running order: the leader
starts near the start/finish line and the remaining drivers are spaced around
the lap. This is intentionally a simplified "progress along the track" model,
labelled as approximate in the UI. It is not telemetry and does not claim to
show the exact physical gap between cars. A later version can replace the
progress calculation with sector or GPS data without changing the component
API.

## Verification

- `npx vitest run src/shared/f1/circuits.test.ts`
- `npx vitest run src/shared/components/f1/CircuitMap.test.tsx`
- `npm --prefix frontend run check`
- `npm --prefix frontend run lint`
- `npm --prefix frontend run build`

The accessibility expectations for both the map and the lap chart are recorded
in `docs/a11y.md`.
