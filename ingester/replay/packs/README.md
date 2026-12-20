# Core race packs

`ingester/replay/packs/` contains the committed schema v2 core packs produced
for [#95](https://github.com/mayjailerrr/f1-race-reasoner/issues/95). They are
the small, curated tier described in
[`docs/race-packs.md`](../../../docs/race-packs.md) §5: enough to exercise dry,
wet, and safety-car-heavy replays without a network, a hosted database, or
full-season data in git.

The replay runner reads both legacy schema v1 fixtures and these schema v2
packs, replaying `track`, `track_sample`, `interval`, and `weather` actions into
the corresponding SQLite tables ([#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96)).
The packs are data files only. Capture tools live under `tools/capture/`, run at
build time, and are never called by tests, CI, or the runtime.

## Committed packs

| Pack | Session key | Round | Conditions | Size | SHA-256 |
| --- | --- | --- | --- | --- | --- |
| `2024_bahrain_dry.json` | 9472 | 1 | Dry, no Safety Car/VSC | 2,079,360 bytes (1.98 MiB) | `78a6373ec7c9341f1377cdcdc7b5421ab9b68840aa51b89c5c022ebab455560a` |
| `2024_canada_wet.json` | 9531 | 9 | Wet, Safety Car | 2,237,185 bytes (2.13 MiB) | `886265e668b6c18e666b009c45ea400f9d5a62353e0dbe50feaf094f698da4af` |
| `2024_qatar_safety_car.json` | 9655 | 23 | Warm, Safety Car and VSC heavy | 1,735,826 bytes (1.66 MiB) | `2aa7186c5736376faa6932faceec32eb765909872f585a7b1a4cb35fa8740bc8` |

Total size is about 5.8 MiB, within the 5–8 MB core-pack target. Each pack is
validated with:

```bash
npm run packs:validate -- --dir ingester/replay/packs
```

The command reports `ok` for all three and emits no errors or warnings.

## Provenance and licence

| Field | Value |
| --- | --- |
| Source | [OpenF1](https://openf1.org/) historical API |
| Base URL | `https://api.openf1.org/v1` |
| Capture date | 2026-12-19 (UTC) |
| `provenance` timestamps | Bahrain `2026-12-19T22:25:33.050Z`; Canada `2026-12-19T22:28:33.436Z`; Qatar `2026-12-19T22:30:34.540Z` |
| Licence statement | OpenF1 historical data, non-commercial academic use |
| Per-pack source URL | `https://api.openf1.org/v1/sessions?session_key=<key>` |

Each pack records its own `provenance.sourceUrl`, `provenance.capturedAt`,
`provenance.license`, and `provenance.sha256`. The checksum is the canonical
SHA-256 of the pack body without `provenance.sha256`; the validator recomputes
it and rejects a mismatch.

OpenF1 historical data is used for non-commercial academic purposes. Keep the
source URL and capture time when reusing a pack, and do not redistribute raw
`location` dumps. The full-rate raw capture lives in `tools/capture/.cache/`
(gitignored) and is not part of this directory. Only derived track geometry,
10-second progress samples, and compact timing, weather, and race-control
arrays are committed.

## Pack notes

* **Bahrain (`2024_bahrain_dry`)**: dry race with no `rainfall=1` weather rows
  and no Safety Car/VSC race-control messages. Track derived from driver 1 lap
  39 (92.608 s), 66 path points. Session window
  `2024-03-02T15:03:42.341Z`–`2024-03-02T16:37:00.763Z`.
* **Canada (`2024_canada_wet`)**: wet race with 28 of 108 weather rows reporting
  rainfall, and Safety Car deployment/in-lap messages. Track derived from driver
  44 lap 70 (74.856 s), 46 path points. Session window
  `2024-06-09T18:03:11.604Z`–`2024-06-09T19:49:53.563Z`.
* **Qatar (`2024_qatar_safety_car`)**: Safety Car and Virtual Safety Car heavy
  race (8 `SafetyCar` race-control rows). Track derived from driver 4 lap 56
  (82.384 s), 75 path points. Session window
  `2024-12-01T16:03:33.083Z`–`2024-12-01T17:35:41.469Z`. Drivers 31 and 43 have
  no `laps` rows because OpenF1 records no completed lap for them; they stay in
  `drivers` as session entrants and therefore have no `positions`, `intervals`,
  or `progress` samples.
* All three packs have 20 drivers, `schemaVersion: 2`, `track_source: "real"`,
  and no post-session race-control rows.

The `round` values come from the captured OpenF1 calendar, counting Grand Prix
(`session_name: "Race"`) sessions only. Sprint sessions have
`session_type: "Race"` in OpenF1 but are excluded, so Bahrain is round 1, Canada
is round 9, and Qatar is round 23.

## Derivation

The builder is `tools/capture/pack.ts`; geometry and progress helpers live in
`tools/capture/derive.ts`.

* `session.date_start` is the earliest lap 1 start, which matches OpenF1's
  `SESSION STARTED` timestamp for all three races.
* `session.date_end` is the later of the last completed lap and the first
  chequered/finish race-control message. Race-control rows outside that window
  are dropped.
* OpenF1 laps are kept contiguous from lap 1 per driver. Trailing
  null-duration laps are dropped; a null-duration lap followed by another lap
  is rejected.
* The track comes from the fastest clean lap (not a pit-out lap, at least 20
  location samples). The points are median-filtered (window 5), normalized into
  a `0 0 1000 700` viewBox with 40 units of padding, and simplified as a closed
  loop with RDP epsilon 1.5.
* Progress samples are taken every 10 seconds per driver from raw `location`
  rows mapped into the same viewBox and projected onto the simplified path.
  Values are rounded to four decimals in `[0, 1]`.
* Positions and intervals are sampled at each lap's earliest (leader)
  completion. Drivers who retired stop at their last completed lap; trailing
  cars that finish after the leader get final rows at their own last completed
  lap.
* Weather uses the latest pre-session sample as a baseline at
  `session.date_start`, then keeps samples inside the session window. `rainfall`
  is normalized to `0` or `1`.
* Race control drops rows before `session.date_start`, preserves the source
  messages, and guarantees `SESSION STARTED` and `SESSION FINISHED` rows.

## Rebuild and validate

From the repository root (Node.js 24 or newer). Capture is build-time only and
needs network access to OpenF1; the raw response cache is resumable and
gitignored.

```bash
npm run packs:build -- --session 9472 --race 2024_bahrain_dry
npm run packs:build -- --session 9531 --race 2024_canada_wet
npm run packs:build -- --session 9655 --race 2024_qatar_safety_car
npm run packs:validate -- --dir ingester/replay/packs
npm run test:capture
```

To rebuild from an existing raw cache without network access, add
`--raw-dir tools/capture/.cache/<session-key>`. Cached runs keep the original
`provenance.capturedAt`; pass `--refresh` to recapture and update it. With the
same cache and builder, rebuilding reproduces the same checksums.

The capture tests use fixtures and a mock transport only. They never call
OpenF1 or any other network service.

### Optional FastF1 fallback

FastF1 can export the same raw cache layout when OpenF1 is unavailable:

```bash
python tools/capture/fastf1_export.py \
  --year 2024 --round 1 \
  --out tools/capture/.cache/fastf1/2024_1

npm run packs:build -- \
  --session 2024001 --race 2024_bahrain_fastf1 \
  --raw-dir tools/capture/.cache/fastf1/2024_1
```

FastF1 is an optional capture dependency, not a runtime dependency. Packs
built with it record `provenance.source: "fastf1"` and follow the same
non-commercial, attributed, derived-only policy.
