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

- `server.pl` — server lifecycle, port resolution, CORS configuration.
- `handlers.pl` — routes, request validation and JSON builders.
- `errors.pl` — `api_error/2`, `reply_error/2`, exception translation.
- `timeouts.pl` — five-second request budget.
- `json_codec.pl` — proof-tree and domain-term JSON encoding.
- `tests/` — API plunit suites and the test loader.
