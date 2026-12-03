# F1 Race Reasoner HTTP API

HTTP/JSON adapter over the unchanged Prolog domain. It does not accept
free-form Prolog goals; every endpoint validates typed inputs.

## Start the server

From the repository root:

```bash
swipl -g http_server -t halt api/server.pl
```

The server listens on `http://localhost:8080` by default.

```bash
curl http://localhost:8080/api/v1/health
# {"status":"ok"}
```

## Read endpoints

| Method | Path | Returns |
|---|---|---|
| GET | `/api/v1/teams` | Team names. |
| GET | `/api/v1/drivers` | Drivers with team and total time. |
| GET | `/api/v1/drivers/{driver}` | Driver detail with laps, stints, pit stops and events. |
| GET | `/api/v1/drivers/{driver}/laps` | Ordered lap times for one driver. |
| GET | `/api/v1/events` | All race events. |
| GET | `/api/v1/track-status` | Explicitly declared SC/VSC laps only. |
| GET | `/api/v1/compounds` | Compounds with base time and degradation. |

Unknown driver ids return `404` with `error.code == "NOT_FOUND"`.

## Query endpoints

| Method | Path | Body |
|---|---|---|
| POST | `/api/v1/legality/check` | `{ "driver": "...", "lap": 3 }` |
| POST | `/api/v1/penalty` | `{ "driver": "...", "lap": 3 }` |
| POST | `/api/v1/strategy/legal` | `{ "driver": "...", "page": 1, "pageSize": 10 }` |
| POST | `/api/v1/strategy/evaluate` | `{ "strategy": ["soft", "hard"] }` |
| POST | `/api/v1/strategy/best` | `{ "driver": "..." }` |

Domain work runs inside the five-second request budget. Invalid fields
return `422 VALIDATION_ERROR`; unknown drivers return `404 NOT_FOUND`;
timeouts return `408 TIMEOUT`.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP port to bind. |
| `FRONTEND_ORIGIN` | (unset) | Extra allowed CORS origin. |

CORS always allows `http://localhost:5173`; setting `FRONTEND_ORIGIN`
adds a second origin without removing the Vite development origin.

```bash
PORT=9000 FRONTEND_ORIGIN=https://f1.example.com \
  swipl -g http_server -t halt api/server.pl
```

The legacy `F1_API_PORT` variable and `--port` argument are still
accepted as fallbacks.

## Errors

All API errors use the same JSON shape:

```json
{"error":{"code":"NOT_FOUND","message":"No such endpoint."}}
```

Codes: `BAD_REQUEST`, `NOT_FOUND`, `VALIDATION_ERROR`, `TIMEOUT`,
`INTERNAL_ERROR`.

Requests are bounded by a 5-second processing timeout through
`timeouts:with_api_timeout/1`.

## Run the API tests

From the repository root:

```bash
swipl -g run_tests -t halt api/tests/run_api_tests.pl
```

The loader consults every `api/tests/*_tests.pl` file. The health suite
starts an in-process server on a free port and makes real HTTP requests
with `http_open/3`.

## Layout

- `server.pl` — server lifecycle, port resolution, CORS configuration and all routes.
- `handlers.pl` — HTTP handlers and exception-to-error translation.
- `validation.pl` — typed request/path validation helpers.
- `views.pl` — pure JSON response builders.
- `errors.pl` — `api_error/2`, `reply_error/2`, exception translation.
- `timeouts.pl` — five-second request budget.
- `json_codec.pl` — proof-tree and domain-term JSON encoding.
- `tests/` — API plunit suites and the test loader.
