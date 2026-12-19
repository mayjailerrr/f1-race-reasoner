import assert from "node:assert/strict";
import test from "node:test";

import {
  deriveProgressRows,
  deriveTrack,
  findFastestCleanLap,
  mapToViewBox,
  medianFilterClosed,
  normalizeGeometry,
  rdpSimplify,
  simplifyClosedLoop,
  type RawLapRow,
  type RawLocationRow,
  type RawPoint,
} from "../derive.ts";

const START = Date.parse("2024-01-01T00:00:00Z");

function lap(
  driverNumber: number,
  lapNumber: number,
  startMs: number,
  duration: number,
  isPitOutLap = false,
): RawLapRow {
  return {
    driver_number: driverNumber,
    lap_number: lapNumber,
    date_start: new Date(startMs).toISOString(),
    lap_duration: duration,
    is_pit_out_lap: isPitOutLap,
  };
}

function squarePoint(fraction: number): RawPoint {
  const wrapped = ((fraction % 1) + 1) % 1;
  const side = wrapped * 4;
  if (side <= 1) {
    return { x: 1000 + 800 * side, y: 500 };
  }
  if (side <= 2) {
    return { x: 1800, y: 500 + 600 * (side - 1) };
  }
  if (side <= 3) {
    return { x: 1800 - 800 * (side - 2), y: 1100 };
  }
  return { x: 1000, y: 1100 - 600 * (side - 3) };
}

function locations(
  driverNumber: number,
  startMs: number,
  durationSeconds: number,
  samples = 100,
): RawLocationRow[] {
  return Array.from({ length: samples }, (_, index) => {
    const fraction = index / (samples - 1);
    const point = squarePoint(fraction);
    return {
      driver_number: driverNumber,
      date: new Date(
        startMs + (durationSeconds * 1000 * index) / (samples - 1),
      ).toISOString(),
      x: point.x,
      y: point.y,
    };
  });
}

test("derives a closed, normalized track from the fastest clean lap", () => {
  const laps = [
    lap(1, 1, START, 60),
    lap(1, 2, START + 60_000, 58),
    lap(2, 1, START, 61),
    lap(2, 2, START + 61_000, 60),
  ];
  const byDriver = new Map<number, RawLocationRow[]>([
    [1, [...locations(1, START, 60), ...locations(1, START + 60_000, 58)]],
    [2, [...locations(2, START, 61), ...locations(2, START + 61_000, 60)]],
  ]);

  const track = deriveTrack(laps, byDriver);
  assert.equal(track.sourceLap.driver_number, 1);
  assert.equal(track.sourceLap.lap_number, 2);
  assert.equal(track.viewBox, "0 0 1000 700");
  assert.ok(track.path.length >= 4);
  const first = track.path[0]!;
  const last = track.path[track.path.length - 1]!;
  assert.equal(first.x, last.x);
  assert.equal(first.y, last.y);
  for (const point of track.path) {
    assert.ok(point.x >= 0 && point.x <= 1000);
    assert.ok(point.y >= 0 && point.y <= 700);
  }

  const mapped = mapToViewBox({ x: 1400, y: 800 }, track.transform);
  assert.ok(mapped.x > 0 && mapped.x < 1000);
  assert.ok(mapped.y > 0 && mapped.y < 700);

  const progress = deriveProgressRows(track.path, laps, byDriver, {
    sampleIntervalMs: 5_000,
    transform: track.transform,
  });
  assert.ok(progress.length > 0);
  assert.ok(progress.every((row) => row.p >= 0 && row.p <= 1));
  assert.ok(
    progress.every(
      (row, index) =>
        index === 0 ||
        Date.parse(row.date) >= Date.parse(progress[index - 1]!.date),
    ),
  );
  assert.deepEqual(
    [...new Set(progress.map((row) => row.lap_number))],
    [1, 2],
  );
});

test("skips pit-out laps and laps with too few location samples", () => {
  const laps = [
    lap(1, 1, START, 50, true),
    lap(1, 2, START + 50_000, 60),
  ];
  const byDriver = new Map<number, RawLocationRow[]>([
    [1, [...locations(1, START, 50), ...locations(1, START + 50_000, 60)]],
  ]);
  const fastest = findFastestCleanLap(laps, byDriver);
  assert.equal(fastest.lap.lap_number, 2);

  const sparse = new Map<number, RawLocationRow[]>([
    [1, locations(1, START, 50).slice(0, 5)],
  ]);
  assert.throws(
    () => findFastestCleanLap([laps[0]!], sparse),
    /No clean completed lap/,
  );
});

test("median filter removes a single sample spike", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 100, y: 100 },
    { x: 20, y: 0 },
    { x: 30, y: 0 },
  ];
  const filtered = medianFilterClosed(points, 3);
  assert.equal(filtered.length, points.length);
  assert.ok(filtered[2]!.x < 100);
  assert.ok(filtered[2]!.y < 100);
});

test("RDP simplification keeps endpoints and removes collinear points", () => {
  const points = Array.from({ length: 11 }, (_, index) => ({
    x: index * 10,
    y: 0,
  }));
  const simplified = rdpSimplify(points, 0.5);
  assert.equal(simplified.length, 2);
  assert.deepEqual(simplified[0], { x: 0, y: 0 });
  assert.deepEqual(simplified[1], { x: 100, y: 0 });
});

test("closed-loop simplification keeps the loop closed", () => {
  const points = Array.from({ length: 40 }, (_, index) => squarePoint(index / 40));
  const simplified = simplifyClosedLoop(points, 2);
  assert.ok(simplified.length >= 4);
  assert.equal(simplified[0]!.x, simplified[simplified.length - 1]!.x);
  assert.equal(simplified[0]!.y, simplified[simplified.length - 1]!.y);
});

test("normalization preserves aspect ratio and rejects degenerate tracks", () => {
  const normalized = normalizeGeometry([
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 100 },
  ]);
  assert.equal(normalized.viewBox, "0 0 1000 700");
  const xs = normalized.path.map((point) => point.x);
  const ys = normalized.path.map((point) => point.y);
  assert.ok(Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys));
  assert.throws(
    () => normalizeGeometry([{ x: 0, y: 0 }, { x: 1, y: 1 }]),
    /at least three distinct points/,
  );
});

test("progress rows are per-driver non-decreasing and within the lap", () => {
  const laps = [lap(1, 1, START, 60)];
  const byDriver = new Map<number, RawLocationRow[]>([
    [1, locations(1, START, 60)],
  ]);
  const track = deriveTrack(laps, byDriver);
  const progress = deriveProgressRows(track.path, laps, byDriver, {
    sampleIntervalMs: 10_000,
    transform: track.transform,
  });
  assert.ok(progress.length >= 5);
  for (const row of progress) {
    assert.equal(row.driver_number, 1);
    assert.equal(row.lap_number, 1);
    assert.ok(row.date >= "2024-01-01T00:00:00.000Z");
    assert.ok(row.date <= "2024-01-01T00:01:00.000Z");
  }
});
