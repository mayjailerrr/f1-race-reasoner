import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { packChecksum } from "../canonical.ts";
import { buildPackFromRaw } from "../pack.ts";
import { validatePack } from "../validate.ts";

const START = Date.parse("2024-01-01T00:00:00Z");

function point(fraction: number): { x: number; y: number } {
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
): Array<Record<string, unknown>> {
  const samples = 100;
  return Array.from({ length: samples }, (_, index) => {
    const sample = point(index / (samples - 1));
    return {
      driver_number: driverNumber,
      date: new Date(
        startMs + (durationSeconds * 1000 * index) / (samples - 1),
      ).toISOString(),
      x: sample.x,
      y: sample.y,
    };
  });
}

async function writeRawFixture(directory: string): Promise<void> {
  await mkdir(directory, { recursive: true });
  const files: Record<string, unknown> = {
    "session.json": [
      {
        session_key: 1,
        meeting_key: 2,
        year: 2024,
        session_type: "Race",
        country_name: "Testland",
        location: "Test",
        circuit_short_name: "Test Circuit",
        date_start: "2023-12-31T23:58:00Z",
        is_cancelled: false,
      },
    ],
    "calendar.json": [
      {
        session_key: 1,
        meeting_key: 2,
        year: 2024,
        session_type: "Race",
        date_start: "2024-01-01T00:00:00Z",
        is_cancelled: false,
      },
    ],
    "drivers.json": [
      {
        driver_number: 1,
        first_name: "One",
        last_name: "Driver",
        full_name: "One Driver",
        name_acronym: "ONE",
        team_name: "Team One",
        team_colour: "123abc",
      },
      {
        driver_number: 2,
        first_name: "Two",
        last_name: "Driver",
        full_name: "Two Driver",
        name_acronym: "TWO",
        team_name: "Team Two",
        team_colour: "abcdef",
      },
    ],
    "laps.json": [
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
        lap_duration: 58,
      },
      {
        driver_number: 2,
        lap_number: 1,
        date_start: "2024-01-01T00:00:00Z",
        lap_duration: 61,
      },
      {
        driver_number: 2,
        lap_number: 2,
        date_start: "2024-01-01T00:01:01Z",
        lap_duration: 60,
      },
    ],
    "position.json": [
      {
        driver_number: 1,
        date: "2023-12-31T23:59:00Z",
        position: 1,
      },
      {
        driver_number: 2,
        date: "2023-12-31T23:59:00Z",
        position: 2,
      },
      {
        driver_number: 2,
        date: "2024-01-01T00:01:30Z",
        position: 1,
      },
    ],
    "intervals.json": [
      {
        driver_number: 1,
        date: "2023-12-31T23:59:00Z",
        gap_to_leader: 0,
        interval: 0,
      },
      {
        driver_number: 2,
        date: "2023-12-31T23:59:00Z",
        gap_to_leader: 1,
        interval: 1,
      },
      {
        driver_number: 2,
        date: "2024-01-01T00:01:30Z",
        gap_to_leader: "+1 LAP",
        interval: "+1 LAP",
      },
    ],
    "weather.json": [
      {
        date: "2023-12-31T23:59:00Z",
        air_temperature: 19,
        track_temperature: 24,
        rainfall: 1,
        humidity: 80,
        wind_speed: 2,
        wind_direction: 90,
      },
      {
        date: "2024-01-01T00:00:30Z",
        air_temperature: 19,
        track_temperature: 24,
        rainfall: 1,
        humidity: 80,
        wind_speed: 2,
        wind_direction: 90,
      },
      {
        date: "2024-01-01T00:01:30Z",
        air_temperature: 20,
        track_temperature: 25,
        rainfall: 0,
        humidity: 70,
        wind_speed: 1,
        wind_direction: 100,
      },
    ],
    "race_control.json": [
      {
        date: "2024-01-01T00:00:00Z",
        driver_number: null,
        lap_number: 1,
        category: "SessionStatus",
        message: "SESSION STARTED",
      },
      {
        date: "2024-01-01T00:02:01Z",
        driver_number: null,
        lap_number: 2,
        category: "Flag",
        flag: "CHEQUERED",
        message: "CHEQUERED FLAG",
      },
    ],
    "stints.json": [
      {
        driver_number: 1,
        stint_number: 1,
        lap_start: 1,
        lap_end: 1,
        compound: "SOFT",
        tyre_age_at_start: 0,
      },
      {
        driver_number: 1,
        stint_number: 2,
        lap_start: 2,
        lap_end: 2,
        compound: "MEDIUM",
        tyre_age_at_start: 0,
      },
      {
        driver_number: 2,
        stint_number: 1,
        lap_start: 1,
        lap_end: 2,
        compound: "HARD",
        tyre_age_at_start: 0,
      },
    ],
    "pit.json": [],
    "location_1.json": [
      ...locations(1, START, 60),
      ...locations(1, START + 60_000, 58),
    ],
    "location_2.json": [
      ...locations(2, START, 61),
      ...locations(2, START + 61_000, 60),
    ],
  };
  for (const [name, payload] of Object.entries(files)) {
    await writeFile(join(directory, name), `${JSON.stringify(payload)}\n`, "utf8");
  }
}

test("builds a validated v2 pack from an offline raw capture", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "capture-build-"));
  t.after(async () => rm(root, { recursive: true, force: true }));
  const rawDir = join(root, "1");
  await writeRawFixture(rawDir);

  const result = await buildPackFromRaw({
    race: "test_race",
    rawDir,
    capturedAt: "2026-12-19T12:00:00Z",
    progressIntervalMs: 5_000,
  });
  const validation = validatePack(result.pack);
  assert.deepEqual(validation.errors, []);
  assert.ok(validation.warnings.some((issue) => issue.rule === "P5"));

  const pack = result.pack;
  assert.equal(pack.schemaVersion, 2);
  assert.equal(pack.race, "test_race");
  const provenance = pack.provenance as Record<string, unknown>;
  assert.equal(provenance.source, "openf1");
  assert.equal(provenance.capturedAt, "2026-12-19T12:00:00.000Z");
  assert.equal(provenance.sha256, packChecksum(pack));

  const session = pack.session as Record<string, unknown>;
  assert.equal(session.date_start, "2024-01-01T00:00:00.000Z");
  assert.equal(session.date_end, "2024-01-01T00:02:01.000Z");
  assert.equal(session.round, 1);
  assert.equal(session.track_source, "real");
  assert.equal(session.session_name, "Testland Grand Prix");

  assert.equal(result.summary.sourceLap.driver_number, 1);
  assert.equal(result.summary.sourceLap.lap_number, 2);
  assert.equal(result.summary.drivers, 2);
  assert.equal(result.summary.laps, 4);
  assert.equal(result.summary.positions, 5);
  assert.equal(result.summary.intervals, 3);
  assert.equal(result.summary.weather, 3);
  assert.equal(result.summary.raceControl, 3);
  assert.ok(result.summary.progress > 0);

  const positions = pack.positions as Array<Record<string, unknown>>;
  assert.equal(positions[0]!.date, "2024-01-01T00:01:00.000Z");
  assert.equal(positions[2]!.date, "2024-01-01T00:01:58.000Z");
  assert.deepEqual(positions[4], {
    date: "2024-01-01T00:02:01.000Z",
    driver_number: 2,
    position: 1,
  });

  const track = pack.track as Record<string, unknown>;
  const path = track.path as Array<{ x: number; y: number }>;
  assert.equal(path[0]!.x, path[path.length - 1]!.x);
  assert.equal(path[0]!.y, path[path.length - 1]!.y);

  const progress = pack.progress as Array<Record<string, unknown>>;
  assert.ok(progress.every((row) => Number(row.p) >= 0 && Number(row.p) <= 1));
});

test("counts only Grand Prix sessions for the round and drops post-race messages", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "capture-round-"));
  t.after(async () => rm(root, { recursive: true, force: true }));
  const rawDir = join(root, "1");
  await writeRawFixture(rawDir);
  await writeFile(
    join(rawDir, "calendar.json"),
    `${JSON.stringify([
      {
        session_key: 9,
        year: 2024,
        session_type: "Race",
        session_name: "Race",
        date_start: "2023-12-31T18:00:00Z",
        is_cancelled: false,
      },
      {
        session_key: 10,
        year: 2024,
        session_type: "Race",
        session_name: "Sprint",
        date_start: "2023-12-31T20:00:00Z",
        is_cancelled: false,
      },
      {
        session_key: 1,
        year: 2024,
        session_type: "Race",
        session_name: "Race",
        date_start: "2024-01-01T00:00:00Z",
        is_cancelled: false,
      },
    ])}\n`,
    "utf8",
  );
  const raceControl = JSON.parse(
    await readFile(join(rawDir, "race_control.json"), "utf8"),
  ) as Array<Record<string, unknown>>;
  raceControl.push({
    date: "2024-01-01T00:10:00Z",
    driver_number: null,
    lap_number: 2,
    category: "Other",
    message: "POST RACE NOTE",
  });
  await writeFile(
    join(rawDir, "race_control.json"),
    `${JSON.stringify(raceControl)}\n`,
    "utf8",
  );

  const result = await buildPackFromRaw({
    race: "test_round",
    rawDir,
    capturedAt: "2026-12-19T12:00:00Z",
  });
  const session = result.pack.session as Record<string, unknown>;
  assert.equal(session.round, 2);
  assert.equal(session.date_end, "2024-01-01T00:02:01.000Z");
  const rows = result.pack.race_control as Array<Record<string, unknown>>;
  assert.ok(!rows.some((row) => row.message === "POST RACE NOTE"));
  assert.ok(rows.some((row) => row.message === "SESSION FINISHED"));
});
