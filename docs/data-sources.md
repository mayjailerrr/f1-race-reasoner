# Data Sources and Ingester Strategy

This document records the live-data source decision made on **2026-12-06**
during live validation of the extension. It is the policy record for the
ingester. The Jolpica client is implemented; authenticated OpenF1 support
remains a separate, deferred issue.

## 1. Decision

The ingester is **source-agnostic**. Every source normalizes into the same
SQLite cache, and the rest of the stack does not care which adapter produced
the rows:

```text
Jolpica-F1 ─┐
Replay     ─┼─► ingester ─► SQLite cache ─► live/ ─► SSE ─► UI
OpenF1     ─┘
```

The decision is:

1. **Jolpica-F1 is the primary source for historical data.**
2. **Deterministic replay is mandatory for demos and CI.**
3. **OpenF1 is optional and opt-in only**, behind an environment-variable
   source selector. It must never be required for a demo, test, or CI run.
4. **OpenF1 is not the primary live source** and must not be documented as
   such.

## 2. Source comparison

| Source | Role | Authentication | Real-time capability | Demo/CI requirement |
| :--- | :--- | :--- | :--- | :--- |
| **Jolpica-F1** | Primary historical source | Public HTTP API; no API key required by the current public policy. Cache responses and respect rate limits. | Historical and current-season results; not a live timing stream. | Not required at runtime; historical data should be cached. |
| **Replay** | Mandatory demo path | None. Fixtures are checked into the repository. | Simulated real-time: a deterministic clock replays a recorded session at 1x, 10x, or 100x through the same SQLite cache. | Required for `/live` demos and browser E2E; no network access. |
| **OpenF1** | Optional live input | Paid API key required while a live F1 session is active. During that window, even historical endpoints are restricted to authenticated users. | Live timing and race-control data when authenticated; restricted or unavailable otherwise. | Never required. Opt-in only via the source selector. |

## 3. OpenF1 policy change evidence

**Discovery date:** 2026-12-06, during live data validation while a race
session was active.

**Observed response:** HTTP `401 Unauthorized` for every request, including
requests for historical data.

Verbatim captured error body:

```json
{"detail": "Live F1 session in progress. Global API access (including past sessions) is restricted to authenticated users until the session ends. Get an API key here: https://buy.stripe.com/..."}
```

The Stripe URL is truncated exactly as captured in the response. It is not a
working link in this document.

This is a policy change, not a transient outage: OpenF1 now requires paid
authentication during live sessions and blocks unauthenticated historical
access while a session is in progress. The project therefore cannot depend on
OpenF1 for demos, tests, or historical ingestion.

## 4. Consequences for the project

- **Historical ingestion:** use Jolpica-F1 as the default source. It provides
  the Ergast-compatible data the ingester needs without a live-session gate.
- **Demos:** use replay. It is deterministic, offline, and produces the same
  `/live` page behavior at 1x, 10x, or 100x. The bundled
  `replay_2024_monza` and `replay_2024_spa` scenarios are the short demo paths;
  the full Jolpica-derived fixtures are selected with `REPLAY_RACE`. Their
  snapshots are CC BY-NC-SA 4.0; see
  [`ingester/replay/fixtures/README.md`](../ingester/replay/fixtures/README.md).
- **OpenF1:** keep it as an optional adapter. It is selected explicitly with
  `INGESTER_SOURCE`; it is not the default historical source and must not be
  used by CI or demo instructions.
- **Tests:** ingester and browser tests use fixtures only and never call an
  external source.

## 5. Current implementation status

This section distinguishes the decision from the code that exists today:

| Area | Current state |
| :--- | :--- |
| Jolpica adapter | Implemented in `ingester/src/jolpica/`; selected by `INGESTER_SOURCE=jolpica`, which is the default. `poll --year YEAR` ingests the latest three completed races. `JOLPICA_BASE_URL` defaults to `https://api.jolpi.ca`. |
| Replay/fixtures | Implemented in `ingester/src/replay_session.ts`, `ingester/replay/`, and `ingester/src/openf1/fixture_client.ts`; selected by `INGESTER_SOURCE=fixture` or the `replay`/`replay-session` commands. Fixtures are schema v1; three schema v2 core packs are committed in `ingester/replay/packs/` (see [`ingester/replay/packs/README.md`](../ingester/replay/packs/README.md)), and v2 parsing is tracked in [#96](https://github.com/mayjailerrr/f1-race-reasoner/issues/96). |
| OpenF1 adapter | Implemented in `ingester/src/openf1/`; selected by `INGESTER_SOURCE=live`. It is optional and deferred: the current code has no authenticated-client configuration, so it is not usable during restricted live windows until a key-aware adapter is added. |
| Source selector | `INGESTER_SOURCE` accepts `jolpica` (default), `live` (optional OpenF1), and `fixture` (offline fixtures). Jolpica runs one bounded snapshot; OpenF1 keeps its polling behaviour. |

## 6. Traceability

- **Policy discovered:** 2026-12-06, live validation.
- **Evidence:** HTTP 401 body quoted in §3.
- **Decision:** Jolpica-F1 primary historical source, replay mandatory for
  demos, OpenF1 optional and opt-in.
- **Architecture:** [`docs/architecture.md`](architecture.md) §7 describes the
  source-agnostic pipeline and deployment.
- **Runtime docs:** [`README.md`](../README.md) and
  [`ingester/README.md`](../ingester/README.md) point here instead of claiming
  OpenF1 is the primary source.

## 7. Curated team colours

Jolpica-F1 exposes constructor identifiers, names, and nationalities but not a
team colour palette. The API therefore keeps a small curated mapping in
[`ingester/src/data/team-colors.json`](../ingester/src/data/team-colors.json):

```text
constructorId -> { primary: "#RRGGBB", secondary: "#RRGGBB" }
```

The values are the 2024 Formula 1 broadcast team-colour palette plus the main
livery/logo accent for each team. They are documentation data, not a live
source, and are never fetched from OpenF1 or Jolpica-F1. The per-team source
notes are recorded in [`docs/data-model.md`](data-model.md) §3.6.

`TEAM_COLORS_PATH` can point the API at another palette file. When a season
includes a constructor that is not mapped, the endpoint returns `null` colours
instead of guessing.

## 8. Jolpica rate-limit protection

Jolpica is a shared public service, so the API treats `429` and `5xx` as
transient. `api/jolpica_client.pl`:

- paces outbound requests with `JOLPICA_MIN_REQUEST_INTERVAL_MS` (default
  `350` ms);
- honours `Retry-After`, capped by `JOLPICA_MAX_RETRY_AFTER_MS` (default
  `4500` ms);
- otherwise retries with exponential backoff from `JOLPICA_RETRY_BASE_MS`
  (default `400` ms), capped by `JOLPICA_MAX_RETRY_MS` (default `2000` ms)
  and jittered by `JOLPICA_RETRY_JITTER_MS` (default `150` ms);
- retries at most `JOLPICA_MAX_ATTEMPTS` times (default `3`), including the
  first attempt, and retries transport failures the same way;
- maps an exhausted `429` to `503 RATE_LIMITED` and keeps `404` as the only
  non-retryable catalogue miss.

`api/api_cache.pl` complements the transport: concurrent misses for one cache
key share a single upstream fetch, and a failed refresh serves the last known
value for `CATALOGUE_STALE_RETRY_SECONDS` (default `60`) instead of failing the
endpoint. The cache remains process-local and is populated from fixtures in
tests, so no test or CI job calls Jolpica.

These controls mitigate rate limits without replacing the provider. They do
not raise Jolpica's quota; ingesting more than the bounded snapshot remains
follow-up work.

## 9. Offline catalogue snapshot

Jolpica's public quota is shared, and a laptop or demo network can exhaust it.
The API can therefore serve the season catalogue from a checked-in snapshot
instead of the network. `JOLPICA_FIXTURE_DIR` enables the mode:

- `docker-compose.yml` and `docker-compose.replay.yml` default it to
  `/app/api/fixtures/jolpica`, so the demo stack works offline.
- An empty value (`JOLPICA_FIXTURE_DIR= docker compose up`) keeps the live
  Jolpica transport.
- On the host, point it at `api/fixtures/jolpica` or leave it unset.

In snapshot mode `/api/v1/seasons` only lists seasons that have a calendar file
in the directory, so the UI cannot land on a year the snapshot cannot answer.
Paginated results are stored per offset (`results~limit=100_offset=100.json`),
which keeps the podium counts correct without network access.

The bundled snapshot covers **2025** and was produced with
`scripts/fetch_jolpica_snapshot.mjs`:

```bash
node scripts/fetch_jolpica_snapshot.mjs 2025 --out api/fixtures/jolpica
```

The script paces requests, honours `Retry-After`, skips files that already
exist (resumable after a `429`), and writes a provenance README next to the
data. The snapshot is Jolpica-F1 data derived from Ergast and is kept under
CC BY-NC-SA 4.0 for non-commercial academic use.

## 10. Data coverage today and the path to a full database

This section is the honest status of the data layer. It separates what the
delivered application can do **today** from what is planned, so the current
gaps are not mistaken for defects in the reasoning engine.

### 10.1 Current coverage

| Layer | What exists today | What is missing |
| :--- | :--- | :--- |
| Domain | Complete synthetic race facts in `data/`, frozen for the MVP. | Nothing; the MVP does not depend on the ingester. |
| Season catalogue | A checked-in **2025** Jolpica snapshot: seasons, calendar, standings, and paginated results (59 files, about 824 KB). | Full historical coverage for every season and round. |
| Live SQLite cache | Generated locally by `ingester/` or by the replay runner. The repository ships three 2024 replay fixtures (Abu Dhabi, Bahrain, Monza) with compounds. | A persistent, fully populated database built from a complete historical ingest or captured race packs. |
| Live feed | Deterministic replay over the local cache; `live/` reads it read-only. | A true low-latency timing feed; that requires a paid provider. |

So the database is **not a complete F1 archive at the moment**. It is a
working cache plus a bounded snapshot: enough to run every page and every
demo, but not enough to answer arbitrary seasons or rounds from live data.

### 10.2 Why the coverage is bounded

- **Jolpica is a shared public service, not a bulk dump.** It exposes
  Ergast-compatible endpoints under a shared quota. The API client already
  retries, backs off, honours `Retry-After`, coalesces concurrent misses, and
  falls back to the snapshot, but those controls cannot raise the quota.
- **The ingester's live poll is deliberately narrow.** `poll --year YEAR`
  ingests the latest three completed races and exits. This keeps a demo run
  short and predictable; it was never a full-season backfill.
- **OpenF1 cannot replace Jolpica as the interactive historical source.** During
  a live session it requires a paid key and blocks unauthenticated historical
  access (§3). Outside live windows its 2023+ history is free, but it is used
  only for build-time capture into committed packs (§11), not at runtime.
- **The cache is a cache, not a source of truth.** `ingester/cache.db` is
  gitignored and rebuilt from fixtures, so a fresh clone has no live sessions
  until the replay runner writes them.

None of these is a bug in the Prolog domain or the API. They are coverage and
operational limits of the external source, and the application is designed to
degrade gracefully around them.

### 10.4 Guarantee for the course deliverable

The delivered application **does not depend on a live external service**:

- the 2025 snapshot makes the calendar, standings, race, strategy, and explain
  pages work offline;
- the bundled replay fixtures make `/live` work offline;
- the API test suite runs entirely against fixtures.

The full historical database is **an extension, not a prerequisite**.
The project can keep evolving after delivery, and the planned work is additive:
expand the snapshot, add the incremental backfill, and optionally plug in a live source. The reasoning engine, API contract, and UI do not need to be
rewritten to support it.

| Work item | Scope | Status |
| :--- | :--- | :--- |
| Offline demo | 2025 snapshot + 2024 replay fixtures | **Done** |
| Race-pack contract | Schema v2, provenance, validation, storage policy in [`race-packs.md`](race-packs.md) | **Done ([#91](https://github.com/mayjailerrr/f1-race-reasoner/issues/91))** |
| Full-season snapshot | All rounds of one season in `api/fixtures/jolpica` | Next |
| Captured race packs | Build-time OpenF1/FastF1 capture and derived tracks | **Done ([#95](https://github.com/mayjailerrr/f1-race-reasoner/issues/95))** |
| Incremental SQLite backfill | Paced, resumable ingest into a persistent DB | Planned |
| Multi-season archive | Several seasons, same pipeline | Planned ([#99](https://github.com/mayjailerrr/f1-race-reasoner/issues/99)) |
| Live timing | Optional provider, never required | Optional |

## 11. Historical capture and race packs

The race-pack contract lives in [`docs/race-packs.md`](race-packs.md). This
section records the source policy behind it, frozen on **2026-12-14**.

### 11.1 OpenF1 historical capture

OpenF1's historical endpoints (2023 onward) are free and unauthenticated
**outside** live F1 session windows. During a live session, the restriction in
§3 still applies: every request, including historical data, returns `401`
unless a paid key is presented.

The project therefore treats OpenF1 as a **build-time capture source only**:

* capture runs on a developer machine, outside live session windows;
* it is paced, sequential, retry-aware, and resumable through a local raw
  cache (`.cache/` under the capture tool, never committed);
* it is never invoked by the application, the replay runner, CI, or tests;
* a failed or unavailable capture never breaks a demo, because the committed
  core packs and the synthetic replay path remain usable.

The capture tool ([#95](https://github.com/mayjailerrr/f1-race-reasoner/issues/95)) lives under `tools/capture/` and produces normalized pack
input, not runtime rows. Full-rate raw endpoints such as `location` and
`car_data` stay in the local cache under `tools/capture/.cache/` (gitignored);
only derived progress, track geometry, and the compact timing/race-control
arrays are packed. The build and validation commands are:

```bash
npm run capture:session -- --session <key>
npm run packs:build -- --session <key> --race <name>
npm run packs:validate -- --dir ingester/replay/packs
npm run test:capture
```

Three schema v2 core packs are committed in `ingester/replay/packs/`: Bahrain
2024 (dry), Canada 2024 (wet), and Qatar 2024 (Safety Car/VSC heavy). Provenance,
checksums, and rebuild notes are in
[`ingester/replay/packs/README.md`](../ingester/replay/packs/README.md).
The capture tests use fixtures and a mock transport and never touch the
network.

### 11.2 FastF1 fallback

FastF1 is an optional Python fallback for the same capture step. It emits the
same normalized pack output (`schemaVersion: 2`) and is not required for any
test, demo, or build that already has committed packs or a downloaded archive.
Its library licence does not grant rights to the underlying timing data, so
FastF1-derived packs follow the same non-commercial, attributed, derived-only
policy as OpenF1 packs.

The fallback exporter is `tools/capture/fastf1_export.py`. It writes the same
raw cache layout as OpenF1 capture, and `npm run packs:build` can consume it
offline with `--raw-dir <dir>` (recording `provenance.source: "fastf1"`). It is
not installed or invoked by the runtime, tests, or CI.

### 11.3 Runtime independence

After a pack is committed or downloaded with its checksum verified, the
runtime is offline and deterministic:

* the ingester reads packs; it does not fetch them;
* the API reads the local SQLite cache;
* replay and tests use fixtures only.

There is no hosted database and no runtime network dependency. The three-tier
storage layout (committed core packs, gitignored `data-archive/`, optional
GitHub Release asset) and its checksum rules are specified in
[`race-packs.md`](race-packs.md) §5.

