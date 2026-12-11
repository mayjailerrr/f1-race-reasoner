# Jolpica-F1 snapshot: 2025

Fetched from https://api.jolpi.ca on 2026-12-10.

Contents:

- `seasons.json` — `/ergast/f1/seasons.json?limit=100&offset=0`
- `2025.json` — the season calendar
- `2025/constructors.json` — the season roster
- `2025/1/results.json` — opening-round results used for the driver roster
- `2025/results~limit=100_offset=*.json` — paginated results used for podium counts
- `2025/<round>/driverStandings.json` and `constructorStandings.json`

The API serves this directory when `JOLPICA_FIXTURE_DIR` points at it. In that
mode `/api/v1/seasons` only lists seasons that have a calendar file here.

Jolpica-F1 data is derived from the Ergast API and distributed under
CC BY-NC-SA 4.0. The snapshot is for non-commercial academic demos.
