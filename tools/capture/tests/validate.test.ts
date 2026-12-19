import assert from "node:assert/strict";
import test from "node:test";

import { packChecksum } from "../canonical.ts";
import { validatePack, type ValidationRule } from "../validate.ts";

function basePack(): Record<string, unknown> {
  const drivers = Array.from({ length: 20 }, (_, index) => ({
    driver_number: index + 1,
    full_name: `Driver ${index + 1}`,
  }));
  const pack: Record<string, unknown> = {
    schemaVersion: 2,
    race: "test_race",
    provenance: {
      source: "openf1",
      sourceUrl: "https://api.openf1.org/v1/sessions?session_key=1",
      capturedAt: "2026-12-19T12:00:00Z",
      license: "OpenF1 historical data, non-commercial academic use",
      sha256: "",
    },
    session: {
      session_key: 1,
      meeting_key: 2,
      year: 2024,
      round: 1,
      track_source: "real",
      session_name: "Test Grand Prix",
      session_type: "Race",
      country_name: "Testland",
      location: "Test",
      circuit_short_name: "Test",
      date_start: "2024-01-01T00:00:00Z",
      date_end: "2024-01-01T00:02:00Z",
      is_cancelled: false,
    },
    drivers,
    laps: [
      {
        driver_number: 1,
        lap_number: 1,
        date_start: "2024-01-01T00:00:00Z",
        lap_duration: 60,
      },
      {
        driver_number: 1,
        lap_number: 2,
        date_start: "2024-01-01T00:01:00Z",
        lap_duration: 60,
      },
    ],
    positions: [
      {
        date: "2024-01-01T00:01:00Z",
        driver_number: 1,
        position: 1,
      },
    ],
    stints: [
      {
        driver_number: 1,
        stint_number: 1,
        lap_start: 1,
        lap_end: 1,
        compound: "soft",
      },
      {
        driver_number: 1,
        stint_number: 2,
        lap_start: 2,
        lap_end: 2,
        compound: "medium",
      },
    ],
    race_control: [
      {
        date: "2024-01-01T00:00:00Z",
        driver_number: null,
        lap_number: 1,
        message: "SESSION STARTED",
      },
    ],
    weather: [
      {
        date: "2024-01-01T00:00:00Z",
        air_temp: 20,
        track_temp: 25,
        rainfall: 0,
        humidity: 50,
        wind_speed: 1,
        wind_direction: 180,
      },
    ],
    intervals: [
      {
        date: "2024-01-01T00:01:00Z",
        driver_number: 1,
        gap_to_leader: 0,
        interval: 0,
      },
    ],
    track: {
      source: "real",
      viewBox: "0 0 100 100",
      path: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 0 },
      ],
    },
    progress: [
      {
        driver_number: 1,
        date: "2024-01-01T00:00:30Z",
        lap_number: 1,
        p: 0.5,
      },
    ],
  };
  resign(pack);
  return pack;
}

function resign(pack: Record<string, unknown>): Record<string, unknown> {
  const provenance = pack.provenance as Record<string, unknown>;
  provenance.sha256 = packChecksum(pack);
  return pack;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function hasError(
  pack: Record<string, unknown>,
  rule: ValidationRule,
): boolean {
  return validatePack(pack).errors.some((issue) => issue.rule === rule);
}

test("accepts a complete v2 pack", () => {
  const result = validatePack(basePack());
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test("rejects invalid schema version and non-finite numbers", () => {
  const version = clone(basePack());
  version.schemaVersion = 1;
  assert.ok(hasError(version, "P1"));

  const infinite = clone(basePack());
  (infinite.progress as Array<Record<string, unknown>>)[0]!.p = Infinity;
  assert.ok(hasError(infinite, "P1"));
});

test("validates provenance and checksum", () => {
  const missing = clone(basePack());
  delete (missing.provenance as Record<string, unknown>).license;
  assert.ok(hasError(missing, "P2"));

  const badSource = clone(basePack());
  (badSource.provenance as Record<string, unknown>).source = "unknown";
  assert.ok(hasError(badSource, "P2"));

  const checksum = clone(basePack());
  (checksum.provenance as Record<string, unknown>).sha256 = "0".repeat(64);
  assert.ok(hasError(checksum, "P3"));
});

test("validates session bounds and track source", () => {
  const end = clone(basePack());
  (end.session as Record<string, unknown>).date_end = "2023-12-31T23:59:00Z";
  resign(end);
  assert.ok(hasError(end, "P4"));

  const trackSource = clone(basePack());
  (trackSource.session as Record<string, unknown>).track_source = "guess";
  resign(trackSource);
  assert.ok(hasError(trackSource, "P4"));
});

test("validates drivers, laps, stints and positions", () => {
  const duplicateDriver = clone(basePack());
  (duplicateDriver.drivers as Array<Record<string, unknown>>)[1]!.driver_number = 1;
  resign(duplicateDriver);
  assert.ok(hasError(duplicateDriver, "P5"));

  const lapGap = clone(basePack());
  (lapGap.laps as Array<Record<string, unknown>>)[1]!.lap_number = 3;
  resign(lapGap);
  assert.ok(hasError(lapGap, "P6"));

  const lapDuration = clone(basePack());
  (lapDuration.laps as Array<Record<string, unknown>>)[0]!.lap_duration = 0;
  resign(lapDuration);
  assert.ok(hasError(lapDuration, "P6"));

  const stintOverlap = clone(basePack());
  (stintOverlap.stints as Array<Record<string, unknown>>)[1]!.lap_start = 1;
  resign(stintOverlap);
  assert.ok(hasError(stintOverlap, "P7"));

  const missingCompound = clone(basePack());
  (missingCompound.stints as Array<Record<string, unknown>>)[0]!.compound = "";
  resign(missingCompound);
  assert.ok(hasError(missingCompound, "P7"));

  const duplicatePosition = clone(basePack());
  (duplicatePosition.positions as Array<Record<string, unknown>>).push({
    date: "2024-01-01T00:01:00Z",
    driver_number: 1,
    position: 2,
  });
  resign(duplicatePosition);
  assert.ok(hasError(duplicatePosition, "P8"));

  const badPosition = clone(basePack());
  (badPosition.positions as Array<Record<string, unknown>>)[0]!.position = 0;
  resign(badPosition);
  assert.ok(hasError(badPosition, "P8"));
});

test("validates progress, track, weather, intervals and race control", () => {
  const progress = clone(basePack());
  (progress.progress as Array<Record<string, unknown>>)[0]!.p = 1.2;
  resign(progress);
  assert.ok(hasError(progress, "P9"));

  const progressOrder = clone(basePack());
  (progressOrder.progress as Array<Record<string, unknown>>).push({
    driver_number: 1,
    date: "2024-01-01T00:00:10Z",
    lap_number: 1,
    p: 0.6,
  });
  resign(progressOrder);
  assert.ok(hasError(progressOrder, "P9"));

  const openTrack = clone(basePack());
  (openTrack.track as Record<string, unknown>).path = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 10, y: 10 },
  ];
  resign(openTrack);
  assert.ok(hasError(openTrack, "P10"));

  const outsideTrack = clone(basePack());
  (outsideTrack.track as Record<string, unknown>).path = [
    { x: -1, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: -1, y: 0 },
  ];
  resign(outsideTrack);
  assert.ok(hasError(outsideTrack, "P10"));

  const weather = clone(basePack());
  (weather.weather as Array<Record<string, unknown>>)[0]!.humidity = 101;
  resign(weather);
  assert.ok(hasError(weather, "P11"));

  const rainfall = clone(basePack());
  (rainfall.weather as Array<Record<string, unknown>>)[0]!.rainfall = 2;
  resign(rainfall);
  assert.ok(hasError(rainfall, "P11"));

  const intervals = clone(basePack());
  (intervals.intervals as Array<Record<string, unknown>>)[0]!.gap_to_leader =
    Number.NaN;
  resign(intervals);
  assert.ok(hasError(intervals, "P11"));

  const event = clone(basePack());
  (event.race_control as Array<Record<string, unknown>>)[0]!.message = "";
  resign(event);
  assert.ok(hasError(event, "P12"));
});

test("rejects child rows that reference absent drivers or sessions", () => {
  const driver = clone(basePack());
  (driver.laps as Array<Record<string, unknown>>)[0]!.driver_number = 99;
  resign(driver);
  assert.ok(hasError(driver, "P13"));

  const session = clone(basePack());
  (session.progress as Array<Record<string, unknown>>)[0]!.session_key = 99;
  resign(session);
  assert.ok(hasError(session, "P13"));
});

test("warns when a real pack does not have 20 drivers", () => {
  const pack = clone(basePack());
  pack.drivers = (pack.drivers as unknown[]).slice(0, 1);
  resign(pack);
  const result = validatePack(pack);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((issue) => issue.rule === "P5"));
});
