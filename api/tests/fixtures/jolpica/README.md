# Jolpica API fixtures

Small, checked-in Jolpica-F1 responses used by the season catalogue and
standings tests. The fixture-backed client means the test suite never calls the
network.

## Sources

Fetched from `https://api.jolpi.ca` on 2026-12-07:

- `seasons.json` — `/ergast/f1/seasons.json?limit=100&offset=0`
- `2024.json` — `/ergast/f1/2024.json`

Standings fixtures fetched on 2026-12-08:

- `2024/16/driverStandings.json` — `/ergast/f1/2024/16/driverStandings.json`
- `2024/1/constructorStandings.json` — `/ergast/f1/2024/1/constructorStandings.json`
- `2024/results.json` — trimmed top-three rows from every round of
  `/ergast/f1/2024/results.json`; used to test cumulative podium counts.

The 2024 schedule response includes the `Sprint` session objects used to
derive `isSprint` and the session list, so no separate sprint-results fixture
is needed.

## Licence

Jolpica-F1 data is derived from the Ergast API and distributed under
CC BY-NC-SA 4.0. These files are kept for non-commercial academic testing
only. See `docs/data-sources.md`.
