# Race Packs

This document is the contract for race packs: the normalized, replayable data
that feeds the ingester, the SQLite cache, and the `/live` experience. It was
frozen on **2026-12-14** in
[#91](https://github.com/mayjailerrr/f1-race-reasoner/issues/91). Later issues
refer back to this document instead of redefining the format.

The contract covers:

* the pack JSON schema (v2, backward compatible with the v1 replay fixtures);
* provenance, licensing, and checksum rules;
* validation rules for offline pack builds;
* the three-tier storage policy and the no-hosted-database decision;
* the deferred domain extension and its gate.

Nothing in this document changes `src/` or `data/`. The graded domain model
stays frozen.

## 1. Decisions

| Decision | Choice |
| --- | --- |
| Hosted database (Neon/Postgres) | **Rejected.** Runtime stays offline and deterministic. |
| Runtime data source | Local SQLite cache, filled from committed packs or a downloaded archive. |
| Capture timing | Build time only. Never in CI, never at runtime. |
| Pack schema | Version 2. Version 1 fixtures remain valid. |
| Core packs | Committed, small, curated. |
| Full season | Gitignored archive plus an optional GitHub Release asset. |
| Raw telemetry | Never committed at full rate. Only derived progress and track geometry are packed. |
| Demo guarantee | A synthetic replay path always exists, so a demo never needs the network. |

The stack after this contract:

```text
capture (build time, optional network)        runtime (offline, deterministic)
--------------------------------------        ---------------------------------
OpenF1 historical ---┐
FastF1 (fallback) ---┼─> normalize -> derive -> validate -> pack
Jolpica-F1 ----------┘                                      |
                                                            v
                                  core packs / downloaded archive
                                                            |
                                                            v
                                   ingester -> SQLite -> live/ -> SSE -> UI
```

Capture and pack building live outside the application hexagon. They produce
input files only. The Prolog domain, API, and frontend never call a capture
source.

## 2. Pack schema v2

A race pack is one JSON object. The canonical example:

```json
{
  "schemaVersion": 2,
  "race": "2024_monza",
  "provenance": {
    "source": "openf1",
    "sourceUrl": "https://api.openf1.org/v1/sessions?session_key=9159",
    "capturedAt": "2026-12-10T02:00:00Z",
    "license": "OpenF1 historical data, non-commercial academic use",
    "sha256": "64 lowercase hexadecimal characters"
  },
  "session": {
    "session_key": 9159,
    "meeting_key": 1219,
    "year": 2024,
    "round": 16,
    "track_source": "real",
    "session_name": "Italian Grand Prix",
    "session_type": "Race",
    "country_name": "Italy",
    "location": "Monza",
    "circuit_short_name": "Monza",
    "date_start": "2024-09-01T13:00:00Z",
    "date_end": "2024-09-01T14:15:00Z",
    "is_cancelled": false
  },
  "drivers": [],
  "laps": [],
  "positions": [],
  "stints": [],
  "race_control": [],
  "weather": [],
  "intervals": [],
  "track": {
    "source": "real",
    "viewBox": "0 0 1000 700",
    "path": [{ "x": 0, "y": 0 }]
  },
  "progress": [
    {
      "driver_number": 16,
      "date": "2024-09-01T13:00:01Z",
      "lap_number": 3,
      "p": 0.42
    }
  ]
}
```

### 2.1 Top-level fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `schemaVersion` | integer | yes | `2` for packs. The replay runner accepts both `1` (legacy fixtures) and `2` (packs). |
| `race` | string | yes | Stable pack name; lowercase letters, digits, and underscores. |
| `provenance` | object | yes | Required in v2; see §3. |
| `session` | object | yes | Session identity, timing bounds, and track source. |
| `drivers` | array | yes | One row per driver who took part. |
| `laps` | array | yes | One row per driver lap, with a driver-specific `date_start`. |
| `positions` | array | yes | Point-in-time race order samples. |
| `stints` | array | yes | Tyre history derived from pit stops or source stints. |
| `race_control` | array | yes | Race-control and session-status messages. |
| `weather` | array | no | Empty or absent means no weather timeline. |
| `intervals` | array | no | Empty or absent means gaps are derived from laps. |
| `track` | object | no | Circuit geometry. Absent means the frontend SVG fallback is used. |
| `progress` | array | no | Per-driver lap progress samples. Absent means the simulator derives motion. |

All timestamps are ISO 8601 strings. Use UTC (`Z`) for generated packs. A
timestamp with an explicit offset is accepted, but the pack builder normalizes
to UTC so packs diff cleanly.

### 2.2 Session

`session.session_key` and `session.date_start` are mandatory. `meeting_key`,
`year`, `round`, `session_type`, `country_name`, `location`, and
`circuit_short_name` are required for real packs; they may be null for
synthetic demo material. `date_end` is null while a replay is in progress.

`session.track_source` is one of:

| Value | Meaning |
| --- | --- |
| `real` | Track path and progress come from captured `location` data. |
| `derived` | Track path or progress was derived from laps and intervals, not raw positions. |
| `synthetic` | Hand-authored demo geometry or simulated motion. |

The API exposes this value as `session.trackSource` so the UI can label a
derived track honestly. It is deliberately **not** added to the timing row
delivered in
[#92](https://github.com/mayjailerrr/f1-race-reasoner/issues/92): timing rows
remain about timing correctness, while `track_source` is session metadata stored
with the tables added in
[#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96).

### 2.3 Laps and timing

Every lap needs `driver_number`, `lap_number`, `date_start`, and
`lap_duration`. `date_start` is the driver's own lap start, not a session-wide
median:

```text
first lap of driver D  -> session.date_start
next lap of driver D   -> previous lap start + previous lap duration
```

`lap_duration` may be null only for a lap that is still in progress in a live
capture. Generated replay packs have a duration for every completed lap.
Sector fields are optional.

### 2.4 Positions

A position sample needs `date`, `driver_number`, and `position` (integer,
starting at 1). A pack may contain one sample per lap or many samples per lap.
Generated replay packs timestamp the order for lap `N` at the moment the race
leader completed lap `N`, which is the earliest completion of that lap number.
The final classification is timestamped when the leader completes the final
lap. Trailing cars keep their own completion timestamps after the leader has
finished.

### 2.5 Stints and compounds

A stint needs `driver_number`, `lap_start`, `lap_end`, and `compound`. Lap
ranges are inclusive. Stints must not overlap for one driver, and every
`lap_start` must exist in `laps`.

Jolpica does not publish compounds. Pack builders may use a curated overlay
(`compounds.json`) keyed by `"<driver_number>:<lap_start>"`. A pack with no
compound information uses `unknown`; it must not invent a compound.

### 2.6 Weather and intervals

`weather` rows contain `date`, `air_temp`, `track_temp`, `rainfall`,
`humidity`, `wind_speed`, and `wind_direction`. Numeric fields may be null when
the source did not report them. `rainfall` is `0` or `1`.

`intervals` rows contain `date`, `driver_number`, `gap_to_leader`, and
`interval`. Both timing values are seconds and may be null. When intervals are
present they are authoritative; when they are absent the timing board derives
gaps from cumulative lap times, and the API says so.

### 2.7 Track and progress

`track.path` is an ordered list of at least three distinct `{x, y}` points in
the declared `viewBox`. The path is closed: the first and last points coincide.
Coordinates must be finite and lie inside the view box.

A progress sample contains `driver_number`, `date`, `lap_number`, and `p`, where
`p` is the fraction of the lap completed in `[0, 1]`. Samples for one driver
must be in non-decreasing time order. Progress is measured along the captured
centreline, so the map and the dots align by construction.

### 2.8 Version 1 compatibility

The v1 replay fixture is a strict subset of the v2 pack. It has
`schemaVersion: 1` and the fields `race`, `session`, `drivers`, `stints`,
`laps`, `positions`, and `race_control`. Missing v2 fields default to empty.

The replay runner (`ingester/src/replay_session.ts`) accepts both
`schemaVersion: 1` and `schemaVersion: 2`. Legacy v1 fixtures replay with the
original actions and leave the new race-pack tables empty; v2 packs add the
`track`, `track_sample`, `interval`, and `weather` actions. Track samples are
batched into one replay action per simulated second. The SQLite tables and
migration to existing caches are implemented in `ingester/src/db.ts` and
`ingester/src/store.ts`; see
[`ingester/SCHEMA.md`](../ingester/SCHEMA.md) for the schema. The committed
Jolpica-derived replay fixtures stay at v1, and the generated core packs in
`ingester/replay/packs/` are v2.

## 3. Provenance and licensing

A v2 pack must record provenance:

| Field | Rule |
| --- | --- |
| `provenance.source` | `openf1`, `jolpica`, `fastf1`, or `synthetic`. |
| `provenance.sourceUrl` | The endpoint or dataset used, or `synthetic` for hand-authored data. |
| `provenance.capturedAt` | ISO 8601 UTC timestamp. |
| `provenance.license` | Short human-readable licence/use statement. |
| `provenance.sha256` | SHA-256 of the pack body, as defined below. |

The checksum covers the pack without its own `provenance.sha256` field. The
canonical form is UTF-8 JSON with object keys sorted lexicographically and no
insignificant whitespace. The validator recomputes it; a mismatch rejects the
pack. Archive release assets additionally publish a sidecar checksum of the
`.tar.zst` file, because that checksum covers the container, not the pack body.

Licensing rules:

* **Jolpica-F1** data is CC BY-NC-SA 4.0. Keep attribution and share adaptations
  under the same licence. Do not use it commercially.
* **OpenF1** historical data is used for non-commercial academic purposes. Keep
  the source URL and capture time, and do not redistribute raw `location` dumps.
  The live-session access restriction is recorded in
  [data-sources.md](data-sources.md) §3.
* **FastF1** is an optional Python fallback. It is a capture tool, not a grant
  of rights to the underlying timing data. Packs built with it follow the same
  non-commercial, attributed, derived-only policy.
* **Synthetic** packs are authored by the project and carry the repository's
  own terms.
* No secrets, API keys, cookies, or authenticated URLs are stored in a pack.
  `sourceUrl` must be safe to publish.

Packs prefer derived data over raw dumps: lap times, intervals, race control,
and derived progress are packed; full-rate `location`, `car_data`, and other
bulk telemetry are not.

## 4. Validation rules

`packs:validate` runs offline and is the only gate between a build and a
committed pack. A build that fails validation must not be committed or
published. The rules are:

| ID | Scope | Rule |
| --- | --- | --- |
| P1 | Document | The file parses as a JSON object, `schemaVersion` is `2`, and no `NaN`/`Infinity` values appear. |
| P2 | Provenance | All five provenance fields are present and non-empty; `source` is one of the allowed values. |
| P3 | Checksum | `provenance.sha256` matches the canonical body checksum. |
| P4 | Session | `session_key` and `date_start` exist; `date_end` is null or not earlier than `date_start`; `track_source` is `real`, `derived`, or `synthetic`. |
| P5 | Drivers | `driver_number` is unique per pack. Real race packs are expected to have 20 drivers; a different count is a warning that must be explained in the pack notes. |
| P6 | Laps | `(driver_number, lap_number)` is unique; lap numbers are contiguous from 1 per driver; `date_start` is non-decreasing per driver; `lap_duration` is positive when present. |
| P7 | Stints | `lap_start <= lap_end`; ranges do not overlap per driver; every `lap_start` has a matching lap; compounds are non-empty and lower-cased by the ingester. |
| P8 | Positions | `date` is a valid timestamp, `driver_number` exists, and `position >= 1`. Duplicate `(driver_number, date)` rows are rejected. |
| P9 | Progress | `p` is finite and within `[0, 1]`; `lap_number >= 1`; samples are non-decreasing in time per driver; `driver_number` exists. |
| P10 | Track | At least three distinct points; first and last points coincide; coordinates are finite and inside `viewBox`; `track.source` equals `session.track_source`. |
| P11 | Weather/intervals | Numeric fields are finite when present; `rainfall` is `0`/`1`; `humidity` is within `[0, 100]`; dates are valid and non-decreasing. |
| P12 | Race control | Every row has a valid `date` and a non-empty `message`; `driver_number`, when set, exists. |
| P13 | References | No child row references a driver or session that is absent from the pack. |
| P14 | Archive | A release archive has a manifest and a published SHA-256 sidecar; extraction must reproduce the manifest exactly. |

Warnings do not block a local build, but they must be resolved or recorded
before a pack is committed as a core pack. Errors block the build.

## 5. Storage policy

### 5.1 No hosted database

Neon or any hosted Postgres is rejected because:

* `live/live_db.pl` is SQLite (ProsQlite); migrating would rewrite the adapter,
  the replay writer, and the test fixtures.
* A hosted database is a runtime network dependency. Demos and CI must work
  offline.
* Storage was never the missing piece; capture and derivation were.

### 5.2 Three tiers

| Tier | Location | Contents | Approximate size | Committed |
| --- | --- | --- | --- | --- |
| Core | `ingester/replay/packs/` | 3-5 real races (dry, wet, safety-car-heavy) plus derived tracks | 5-8 MB | Yes |
| Archive | `data-archive/` | Full-season packs | 30-60 MB | No (gitignored) |
| Release | GitHub Release asset | Full-season `.tar.zst` plus checksum | 30-60 MB | No |

Commands available from
[#95](https://github.com/mayjailerrr/f1-race-reasoner/issues/95):

```bash
npm run capture:session -- --session <key>
npm run packs:build -- --session <key> --race <name>
npm run packs:validate -- --dir ingester/replay/packs
```

Commands planned for
[#99](https://github.com/mayjailerrr/f1-race-reasoner/issues/99):

```bash
npm run packs:build -- --season 2024 --all
npm run packs:fetch -- --season 2024
```

`packs:fetch` downloads the release asset, verifies its checksum, and extracts
it into `data-archive/`. After that step the runtime is offline: no API, no
capture, and no download is required to replay the season.

### 5.3 Current state (2026-12-19)

The committed replay material in `ingester/replay/fixtures/` is still v1: two
hand-authored synthetic fixtures and three Jolpica-derived full-race fixtures.
They stay in place so the existing demo and Playwright paths do not change;
the replay runner accepts them alongside v2 packs.

The first v2 core packs now live in `ingester/replay/packs/`, produced by
[#95](https://github.com/mayjailerrr/f1-race-reasoner/issues/95):

| Pack | Session | Conditions | Size |
| --- | --- | --- | --- |
| `2024_bahrain_dry.json` | Bahrain, round 1 | Dry, no Safety Car/VSC | 1.98 MiB |
| `2024_canada_wet.json` | Canada, round 9 | Wet, Safety Car | 2.13 MiB |
| `2024_qatar_safety_car.json` | Qatar, round 23 | Safety Car and VSC heavy | 1.66 MiB |

`npm run packs:validate -- --dir ingester/replay/packs` reports `ok` for all
three with no errors or warnings. Provenance, checksums, pack notes, and the
rebuild recipe are in
[`ingester/replay/packs/README.md`](../ingester/replay/packs/README.md). The
ingester and replay runner read these v2 packs in
[#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96);
[#99](https://github.com/mayjailerrr/f1-race-reasoner/issues/99) builds the
season archive.

The storage rules already apply:

* no generated data inside `data/`;
* no full-season raw `location` in git (the build-time cache is
  `tools/capture/.cache/`, gitignored);
* `data-archive/` is ignored by git;
* core packs are reviewed like source files, with provenance attached.

## 6. Deferred domain extension

**Status:** frozen. **Recorded:** 2026-12-14.

The Prolog domain is not extended while the work in
[#92](https://github.com/mayjailerrr/f1-race-reasoner/issues/92)-[#97](https://github.com/mayjailerrr/f1-race-reasoner/issues/97)
is in progress. Revisit this entry only after those issues are accepted and the
owner explicitly approves the change.

Proposed additive rules:

| Proposed fact | Proposed penalty | Notes |
| --- | --- | --- |
| `event(Lap, causing_collision, Driver, with(Other))` | Five-second penalty | Decide 5s vs 10s against the FIA wording before coding. |
| `event(Lap, yellow_flag, Driver, ignored)` | Drive-through | Needs a real yellow-flag period in the data. |
| `event(Lap, pit_speeding, Driver, kmh(N))` | Five-second penalty | Needs pit-lane speed data. |
| `track_status(Lap, red)` | Contextual | Red-flag periods are display-only until approved. |

Files that would change if approved: `src/rules_legality.pl`,
`src/rules_penalties.pl`, `src/rules_flags.pl`, `data/base_scenario.pl`, and the
matching `tests/rules_*_tests.pl`.

Risk: the graded MVP tests. Mitigation: additive predicates and new event
types only, with no edits to existing clauses. Nothing in this contract
authorizes those edits.

## 7. Related documents

* [data-sources.md](data-sources.md): source policy and historical capture
  windows.
* [data-model.md](data-model.md): SQLite tables and columns.
* [replay.md](replay.md): replay runner semantics and fixture format.
* [../ingester/SCHEMA.md](../ingester/SCHEMA.md): cache schema including race-pack
  tables.
* [../ingester/replay/fixtures/README.md](../ingester/replay/fixtures/README.md):
  provenance and rebuild recipe for the committed fixtures.
