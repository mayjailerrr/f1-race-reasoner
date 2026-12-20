# Replay fixtures

`ingester/replay/fixtures/` contains deterministic demo fixtures for the
`/live` replay path. Two kinds of files live here:

- **Raw Jolpica snapshots** in `2024_bahrain/`, `2024_monza/`, and
  `2024_abu_dhabi/`. Each directory has `results.json`, `laps.json`,
  `pitstops.json`, and `compounds.json` in the Ergast-compatible JSON shape
  returned by Jolpica-F1. `compounds.json` and `race_control.json` are curated
  overlays, not Jolpica responses. `race_control.json` is an array of OpenF1
  style race-control rows (`date`, `message`, and optional `driver_number`,
  `lap_number`, `category`, `flag`, `scope`, `sector`, `qualifying_phase`) used
  to exercise the documented event and track-status mapping during demos.
- **Replay-ready fixtures** named `replay_2024_*.json`. These are the files the
  replay runner reads through `REPLAY_RACE`.

The existing `replay_2024_monza.json` and `replay_2024_spa.json` are synthetic,
short demo fixtures. They are intentionally kept small for the default demo and
Playwright replay test. The Jolpica-derived Monza fixture is
`replay_2024_monza_jolpica.json` so replacing it does not break those tests.

The generated fixtures are schema v1 and remain supported by the replay runner.
The v2 race-pack contract (provenance, track, progress, weather, intervals) is
in [`docs/race-packs.md`](../../../docs/race-packs.md); the runner accepts both
v1 fixtures and the v2 packs under `ingester/replay/packs/`
([#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96)).

## Source and provenance

| Field | Value |
| --- | --- |
| Source | [Jolpica-F1](https://github.com/jolpica/jolpica-f1), Ergast-compatible API |
| API host | `https://api.jolpi.ca` |
| Seasons | 2024 |
| Races | Bahrain (round 1), Italian Grand Prix / Monza (round 16), Abu Dhabi (round 24) |
| Original snapshot date | 2026-12-06 |
| Re-fetched | 2026-12-07; the original `scratch/fixtures/` directory was not present in the workspace |
| User agent | `f1-race-reasoner-fixture-fetch/0.1 (academic replay fixture)` |

Endpoints used for each race (`{round}` is `1`, `16`, or `24`):

```text
https://api.jolpi.ca/ergast/f1/2024/{round}/results.json
https://api.jolpi.ca/ergast/f1/2024/{round}/laps.json
https://api.jolpi.ca/ergast/f1/2024/{round}/pitstops.json
```

Jolpica paginates with `limit` and `offset`. The snapshots were fetched with
`limit=100` and merged into one file per endpoint. For `laps.json`, Jolpica
paginates timing rows rather than whole lap objects; the fetch script merges
pages by lap number, unions timings by `driverId`, and writes one lap object per
race lap. `MRData.total` is normalized to the number of records in the merged
file, not the original timing-row count.

The raw snapshots are committed for reproducibility and provenance. The replay
runner does not read the raw directories directly; it reads the generated
`replay_2024_*.json` files.

## License and attribution

The Jolpica-F1 API data is licensed under
[Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International
(CC BY-NC-SA 4.0)](https://creativecommons.org/licenses/by-nc-sa/4.0/).
See the upstream terms at
<https://github.com/jolpica/jolpica-f1/blob/main/TERMS.md>.

These fixture snapshots are redistributed for a non-commercial academic
project under CC BY-NC-SA 4.0. They may not be used commercially. If you reuse
or adapt these fixture files, keep the attribution to Jolpica-F1 and share the
resulting data under the same license. The repository's source code and these
fixture snapshots are separate works; no broader license is implied for either.

## Adding or refreshing a raw snapshot

From the repository root:

```bash
./ingester/scripts/fetch-jolpica-fixture.sh 2024 1 2024_bahrain
./ingester/scripts/fetch-jolpica-fixture.sh 2024 16 2024_monza
./ingester/scripts/fetch-jolpica-fixture.sh 2024 24 2024_abu_dhabi
```

Or from `ingester/`:

```bash
npm run fixtures:fetch -- 2024 1 2024_bahrain
```

The script fetches every page, merges the response, and writes the three JSON
files into `ingester/replay/fixtures/<name>/`. A single page can also be
inspected manually:

```bash
curl -fsS \
  -A 'f1-race-reasoner-fixture-fetch/0.1 (academic replay fixture)' \
  'https://api.jolpi.ca/ergast/f1/2024/1/results.json?limit=100&offset=0' \
  | jq '.MRData.RaceTable.Races[0].Results | length'
```

## Building a replay-ready fixture

Generate a replay fixture from a raw snapshot:

```bash
cd ingester
npm run fixtures:build -- \
  --race replay_2024_bahrain \
  --input replay/fixtures/2024_bahrain \
  --output replay/fixtures/replay_2024_bahrain.json
```

Build the other two the same way:

```bash
npm run fixtures:build -- \
  --race replay_2024_monza_jolpica \
  --input replay/fixtures/2024_monza \
  --output replay/fixtures/replay_2024_monza_jolpica.json

npm run fixtures:build -- \
  --race replay_2024_abu_dhabi \
  --input replay/fixtures/2024_abu_dhabi \
  --output replay/fixtures/replay_2024_abu_dhabi.json
```

The converter derives session and driver rows from the Jolpica snapshot,
synthesizes per-driver lap starts from the lap-time records, derives stints from
pit stops, and builds `race_control` from the curated `race_control.json`
overlay when present. Without the overlay it emits only `SESSION STARTED` and
`SESSION FINISHED`; with the overlay it still adds whichever of those two
session-boundary rows is missing. Overlay rows are validated for a non-empty
`message` and a valid `date`, then sorted chronologically.

Timing model:

* lap 1 starts at `session.date_start` for every driver;
* each later lap starts at that driver's previous start plus that driver's
  previous `lap_duration`;
* the order for lap `N` is timestamped when the leader completes lap `N`;
* the final classification and `SESSION FINISHED` are timestamped when the
  leader completes the final lap;
* trailing cars keep their own timestamps, so the replay continues until the
  last recorded lap or event.

Jolpica does not expose tyre compounds. `compounds.json` in each raw snapshot
directory restores the curated compounds:

```json
{
  "16:1": "SOFT",
  "16:24": "HARD"
}
```

The key is `"<driver_number>:<lap_start>"`. The builder overlays matching stints
and fails if an entry matches no stint, so a stale overlay cannot silently
discard compounds. Without the overlay, stints are `unknown`.

When refreshing raw snapshots, re-check `compounds.json` against the new pit-stop
boundaries. A changed stop lap invalidates that key.

## Validating

```bash
cd ingester
jq empty replay/fixtures/2024_bahrain/results.json \
  replay/fixtures/2024_bahrain/laps.json \
  replay/fixtures/2024_bahrain/pitstops.json \
  replay/fixtures/2024_bahrain/compounds.json \
  replay/fixtures/2024_bahrain/race_control.json
npm test -- tests/replay-fixtures.test.ts
REPLAY_RACE=replay_2024_bahrain \
REPLAY_SPEED=1000 \
INGESTER_DB_PATH=/tmp/replay-check.db \
node dist/cli.js replay-session
```
