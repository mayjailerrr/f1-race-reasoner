import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  CaptureError,
  OpenF1Capture,
  parseRetryAfter,
  readRawMeta,
  type CaptureResponse,
  type CaptureTransport,
} from "../openf1.ts";

function response(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): CaptureResponse {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get(name: string): string | null {
        return headers[name.toLowerCase()] ?? null;
      },
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function payloadFor(url: string): unknown {
  const parsed = new URL(url);
  const endpoint = parsed.pathname.split("/").at(-1);
  if (endpoint === "sessions") {
    if (parsed.searchParams.has("year")) {
      return [
        {
          session_key: 9472,
          year: 2024,
          session_type: "Race",
          date_start: "2024-03-02T15:00:00+00:00",
        },
      ];
    }
    return [
      {
        session_key: 9472,
        year: 2024,
        session_type: "Race",
        date_start: "2024-03-02T15:00:00+00:00",
      },
    ];
  }
  if (endpoint === "drivers") {
    return [
      { driver_number: 1, full_name: "Max Verstappen" },
      { driver_number: 16, full_name: "Charles Leclerc" },
    ];
  }
  if (endpoint === "location") {
    return [
      {
        driver_number: Number(parsed.searchParams.get("driver_number")),
        date: "2024-03-02T15:03:43+00:00",
        x: 10,
        y: 20,
      },
    ];
  }
  return [];
}

test("captures every endpoint sequentially and writes a resumable cache", async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), "capture-openf1-"));
  t.after(async () => rm(cacheDir, { recursive: true, force: true }));
  const calls: string[] = [];
  const sleeps: number[] = [];
  const transport: CaptureTransport = async (url) => {
    calls.push(url);
    return response(200, payloadFor(url));
  };
  const capture = new OpenF1Capture({
    cacheDir,
    transport,
    sleep: async (milliseconds) => {
      sleeps.push(milliseconds);
    },
    minIntervalMs: 350,
    now: () => Date.parse("2026-12-19T12:00:00Z"),
  });

  const result = await capture.captureSession(9472);
  assert.equal(result.sessionKey, 9472);
  assert.equal(result.requested, calls.length);
  assert.equal(result.cached, 0);
  assert.equal(sleeps.length, calls.length - 1);
  assert.ok(sleeps.every((milliseconds) => milliseconds === 350));

  const paths = calls.map((url) => new URL(url).pathname);
  for (const endpoint of [
    "sessions",
    "drivers",
    "laps",
    "position",
    "intervals",
    "race_control",
    "weather",
    "pit",
    "stints",
    "overtakes",
    "location",
  ]) {
    assert.ok(
      paths.some((path) => path.endsWith(`/${endpoint}`)),
      `expected a request to ${endpoint}`,
    );
  }
  assert.equal(
    calls.filter((url) => new URL(url).pathname.endsWith("/location")).length,
    2,
  );

  const meta = await readRawMeta(result.rawDir);
  assert.equal(meta?.capturedAt, "2026-12-19T12:00:00.000Z");
  assert.equal(meta?.sessionKey, 9472);
  const laps = JSON.parse(
    await readFile(join(result.rawDir, "laps.json"), "utf8"),
  ) as unknown[];
  assert.deepEqual(laps, []);
});

test("reuses a complete cache without touching the transport", async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), "capture-resume-"));
  t.after(async () => rm(cacheDir, { recursive: true, force: true }));
  const first = new OpenF1Capture({
    cacheDir,
    transport: async (url) => response(200, payloadFor(url)),
    sleep: async () => {},
  });
  const captured = await first.captureSession(9472);

  let calls = 0;
  const second = new OpenF1Capture({
    cacheDir,
    transport: async () => {
      calls += 1;
      throw new Error("transport must not be called for a complete cache");
    },
    sleep: async () => {},
  });
  const resumed = await second.captureSession(9472);
  assert.equal(calls, 0);
  assert.equal(resumed.requested, 0);
  assert.ok(resumed.cached > 0);
  assert.equal(resumed.capturedAt, captured.capturedAt);
});

test("fills only the missing files in a partial cache", async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), "capture-partial-"));
  t.after(async () => rm(cacheDir, { recursive: true, force: true }));
  const first = new OpenF1Capture({
    cacheDir,
    transport: async (url) => response(200, payloadFor(url)),
    sleep: async () => {},
  });
  const captured = await first.captureSession(9472);
  await unlink(join(captured.rawDir, "laps.json"));

  const requested: string[] = [];
  const second = new OpenF1Capture({
    cacheDir,
    transport: async (url) => {
      requested.push(new URL(url).pathname);
      return response(200, payloadFor(url));
    },
    sleep: async () => {},
  });
  const resumed = await second.captureSession(9472);
  assert.equal(resumed.requested, 1);
  assert.deepEqual(requested, ["/v1/laps"]);
});

test("honours Retry-After and retries transient failures", async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), "capture-retry-"));
  t.after(async () => rm(cacheDir, { recursive: true, force: true }));
  let driversCalls = 0;
  const sleeps: number[] = [];
  const capture = new OpenF1Capture({
    cacheDir,
    minIntervalMs: 350,
    maxRetries: 2,
    retryBaseMs: 1_000,
    transport: async (url) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/drivers")) {
        driversCalls += 1;
        if (driversCalls === 1) {
          return response(429, { detail: "slow down" }, { "retry-after": "1" });
        }
      }
      return response(200, payloadFor(url));
    },
    sleep: async (milliseconds) => {
      sleeps.push(milliseconds);
    },
  });

  await capture.captureSession(9472);
  assert.equal(driversCalls, 2);
  assert.ok(sleeps.includes(1_000));
});

test("uses exponential backoff for repeated server failures", async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), "capture-backoff-"));
  t.after(async () => rm(cacheDir, { recursive: true, force: true }));
  let attempts = 0;
  const sleeps: number[] = [];
  const capture = new OpenF1Capture({
    cacheDir,
    minIntervalMs: 0,
    maxRetries: 3,
    retryBaseMs: 1_000,
    retryMaxMs: 8_000,
    transport: async (url) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/weather")) {
        attempts += 1;
        if (attempts <= 2) {
          return response(500, { detail: "temporary" });
        }
      }
      return response(200, payloadFor(url));
    },
    sleep: async (milliseconds) => {
      sleeps.push(milliseconds);
    },
  });

  await capture.captureSession(9472);
  assert.equal(attempts, 3);
  assert.deepEqual(sleeps, [1_000, 2_000]);
});

test("does not retry a non-transient HTTP error", async (t) => {
  const cacheDir = await mkdtemp(join(tmpdir(), "capture-404-"));
  t.after(async () => rm(cacheDir, { recursive: true, force: true }));
  let calls = 0;
  const capture = new OpenF1Capture({
    cacheDir,
    maxRetries: 3,
    transport: async (url) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/weather")) {
        calls += 1;
        return response(404, { detail: "missing" });
      }
      return response(200, payloadFor(url));
    },
    sleep: async () => {},
  });

  await assert.rejects(
    capture.captureSession(9472),
    (error: unknown) =>
      error instanceof CaptureError &&
      error.status === 404 &&
      error.message.includes("HTTP 404"),
  );
  assert.equal(calls, 1);
});

test("validates session keys and parses Retry-After forms", async () => {
  const capture = new OpenF1Capture({
    cacheDir: "/tmp/unused",
    transport: async () => response(200, []),
    sleep: async () => {},
  });
  await assert.rejects(
    capture.captureSession(0),
    (error: unknown) => error instanceof CaptureError,
  );
  assert.equal(parseRetryAfter("2", 0), 2_000);
  assert.equal(
    parseRetryAfter("Wed, 21 Oct 2015 07:28:00 GMT", Date.parse("2015-10-21T07:27:00Z")),
    60_000,
  );
  assert.equal(parseRetryAfter("not-a-date", 0), null);
  assert.equal(parseRetryAfter(null, 0), null);
});
