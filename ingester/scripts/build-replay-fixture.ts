import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { mapRace } from "../src/jolpica/mapper";
import type { JolpicaRace } from "../src/jolpica/types";
import type { JsonRecord } from "../src/types";

interface Options {
  race: string;
  input: string;
  output: string;
}

interface LapTimeline {
  /** `${driverNumber}:${lapNumber}` -> lap start in epoch milliseconds. */
  starts: Map<string, number>;
  /** lap number -> when the race leader completed it. */
  leaderAt: Map<number, number>;
  /** when the leader completed the final lap (the chequered flag). */
  raceEnd: number;
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const [results, laps, pitStops] = await Promise.all([
    readRace(options.input, "results"),
    readRace(options.input, "laps"),
    readRace(options.input, "pitstops"),
  ]);
  const race: JolpicaRace = {
    ...results,
    Results: results.Results ?? [],
    Laps: laps.Laps ?? [],
    PitStops: pitStops.PitStops ?? [],
  };
  const year = requiredInt(race.season, "race.season");
  const mapped = mapRace(race, year, []);
  const sessionStart = timestamp(mapped.session.date_start, "session.date_start");
  const timeline = buildLapTimeline(mapped.laps, sessionStart);
  const numbers = driverNumbers(race);
  const compounds = await readCompounds(options.input);
  const stints = applyCompounds(mapped.stints, compounds);
  const positions = mapPositions(race, mapped, numbers, timeline);
  const raceControl = await readRaceControl(
    options.input,
    mapped,
    timeline,
    sessionStart,
  );
  const fixture = {
    schemaVersion: 1,
    race: options.race,
    session: {
      ...mapped.session,
      session_name: race.raceName,
      is_cancelled: false,
    },
    drivers: mapped.drivers,
    stints,
    laps: mapLaps(mapped.laps, timeline),
    positions,
    race_control: raceControl,
  };

  await writeFile(options.output, `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
  process.stdout.write(
    `wrote ${options.output}: ${mapped.drivers.length} drivers, ${fixture.laps.length} laps, ${positions.length} positions, ${stints.length} stints, ${compounds.size} curated compounds\n`,
  );
}

function parseOptions(args: string[]): Options {
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === undefined || !arg.startsWith("--")) {
      throw new Error(`unexpected argument: ${String(arg)}`);
    }
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`missing value for ${arg}`);
    }
    values.set(arg.slice(2), value);
    index += 1;
  }
  return {
    race: requiredOption(values, "race"),
    input: requiredOption(values, "input"),
    output: requiredOption(values, "output"),
  };
}

function requiredOption(values: Map<string, string>, name: string): string {
  const value = values.get(name)?.trim();
  if (value === undefined || value === "") {
    throw new Error(`missing --${name}`);
  }
  return value;
}

async function readRace(dir: string, endpoint: string): Promise<JolpicaRace> {
  const path = join(dir, `${endpoint}.json`);
  const payload = JSON.parse(await readFile(path, "utf8")) as {
    MRData?: { RaceTable?: { Races?: JolpicaRace[] } };
  };
  const race = payload.MRData?.RaceTable?.Races?.[0];
  if (race === undefined) {
    throw new Error(`${path} does not contain MRData.RaceTable.Races[0]`);
  }
  return race;
}

function buildLapTimeline(laps: JsonRecord[], sessionStart: number): LapTimeline {
  const byDriver = new Map<number, JsonRecord[]>();
  for (const lap of laps) {
    const driver = requiredInt(lap.driver_number, "lap.driver_number");
    const rows = byDriver.get(driver) ?? [];
    rows.push(lap);
    byDriver.set(driver, rows);
  }

  const starts = new Map<string, number>();
  const finishes = new Map<string, number>();
  const leaderAt = new Map<number, number>();
  const lastLapByDriver = new Map<number, number>();
  let lastCompletion = sessionStart;
  let lastLapNumber = 0;

  for (const [driver, rows] of byDriver) {
    const ordered = [...rows].sort(
      (left, right) =>
        requiredInt(left.lap_number, "lap.lap_number") -
        requiredInt(right.lap_number, "lap.lap_number"),
    );
    let cursor = sessionStart;
    for (const lap of ordered) {
      const lapNumber = requiredInt(lap.lap_number, "lap.lap_number");
      starts.set(lapKey(driver, lapNumber), cursor);
      const duration = numberOrNull(lap.lap_duration);
      if (duration !== null && duration > 0) {
        cursor += Math.round(duration * 1000);
      }
      finishes.set(lapKey(driver, lapNumber), cursor);
      const leader = leaderAt.get(lapNumber);
      leaderAt.set(lapNumber, leader === undefined ? cursor : Math.min(leader, cursor));
      lastLapByDriver.set(driver, lapNumber);
      lastLapNumber = Math.max(lastLapNumber, lapNumber);
      lastCompletion = Math.max(lastCompletion, cursor);
    }
  }

  let raceEnd = Number.POSITIVE_INFINITY;
  for (const [driver, lapNumber] of lastLapByDriver) {
    if (lapNumber !== lastLapNumber) {
      continue;
    }
    const finish = finishes.get(lapKey(driver, lapNumber));
    if (finish !== undefined) {
      raceEnd = Math.min(raceEnd, finish);
    }
  }
  if (!Number.isFinite(raceEnd)) {
    raceEnd = lastCompletion;
  }

  return { starts, leaderAt, raceEnd };
}

function lapKey(driverNumber: number, lapNumber: number): string {
  return `${driverNumber}:${lapNumber}`;
}

async function readCompounds(dir: string): Promise<Map<string, string>> {
  const path = join(dir, "compounds.json");
  let payload: unknown;
  try {
    payload = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return new Map();
    }
    if (error instanceof SyntaxError) {
      throw new Error(`${path} is not valid JSON`);
    }
    throw error;
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error(`${path} must contain a JSON object of "driver:lap_start" -> compound`);
  }
  const compounds = new Map<string, string>();
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`${path}: the compound for ${key} must be a non-empty string`);
    }
    compounds.set(key, value.trim().toUpperCase());
  }
  return compounds;
}

function applyCompounds(
  stints: JsonRecord[],
  compounds: Map<string, string>,
): JsonRecord[] {
  if (compounds.size === 0) {
    return stints;
  }
  let matched = 0;
  const rows = stints.map((stint) => {
    const key = lapKey(
      requiredInt(stint.driver_number, "stint.driver_number"),
      requiredInt(stint.lap_start, "stint.lap_start"),
    );
    const compound = compounds.get(key);
    if (compound === undefined) {
      return stint;
    }
    matched += 1;
    return { ...stint, compound };
  });
  if (matched !== compounds.size) {
    throw new Error(
      `compounds.json has ${compounds.size} entries but only ${matched} matched a stint`,
    );
  }
  return rows;
}

function mapLaps(laps: JsonRecord[], timeline: LapTimeline): JsonRecord[] {
  return laps.map((lap) => {
    const driverNumber = requiredInt(lap.driver_number, "lap.driver_number");
    const lapNumber = requiredInt(lap.lap_number, "lap.lap_number");
    const start = timeline.starts.get(lapKey(driverNumber, lapNumber));
    if (start === undefined) {
      throw new Error(`lap ${lapNumber} for driver ${driverNumber} has no start time`);
    }
    return {
      ...lap,
      date_start: new Date(start).toISOString(),
      is_pit_out_lap: Boolean(lap.is_pit_out_lap),
    };
  });
}

function mapPositions(
  race: JolpicaRace,
  mapped: ReturnType<typeof mapRace>,
  numbers: Map<string, number>,
  timeline: LapTimeline,
): JsonRecord[] {
  const rows: JsonRecord[] = [];
  for (const lap of race.Laps ?? []) {
    const lapNumber = optionalInt(lap.number);
    const at = lapNumber === null ? undefined : timeline.leaderAt.get(lapNumber);
    if (lapNumber === null || at === undefined) {
      continue;
    }
    for (const timing of lap.Timings ?? []) {
      const driverNumber = numbers.get(timing.driverId);
      const position = positiveInt(timing.position);
      if (driverNumber === undefined || position === null) {
        continue;
      }
      rows.push({
        session_key: mapped.sessionKey,
        meeting_key: mapped.sessionKey,
        date: new Date(at).toISOString(),
        driver_number: driverNumber,
        position,
      });
    }
  }

  const finalDate = new Date(timeline.raceEnd).toISOString();
  for (const result of race.Results ?? []) {
    const driverNumber = numbers.get(result.Driver.driverId);
    const position = positiveInt(result.position);
    if (driverNumber === undefined || position === null) {
      continue;
    }
    rows.push({
      session_key: mapped.sessionKey,
      meeting_key: mapped.sessionKey,
      date: finalDate,
      driver_number: driverNumber,
      position,
    });
  }
  return rows;
}

async function readRaceControl(
  inputDir: string,
  mapped: ReturnType<typeof mapRace>,
  timeline: LapTimeline,
  sessionStart: number,
): Promise<JsonRecord[]> {
  const path = join(inputDir, "race_control.json");
  let payload: unknown;
  try {
    payload = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return mapRaceControl(mapped, timeline, sessionStart);
    }
    if (error instanceof SyntaxError) {
      throw new Error(`${path} is not valid JSON`);
    }
    throw error;
  }
  if (!Array.isArray(payload)) {
    throw new Error(`${path} must contain a JSON array`);
  }

  const indexed = payload.map((value, index) => {
    const source = `${path}[${index}]`;
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error(`${source} must be an object`);
    }
    const record = value as JsonRecord;
    const message = requiredString(record, "message", source);
    const date = new Date(timestamp(record.date, `${source}.date`)).toISOString();
    return {
      index,
      row: {
        session_key: mapped.sessionKey,
        meeting_key: mapped.sessionKey,
        date,
        driver_number: optionalInt(record.driver_number),
        lap_number: optionalInt(record.lap_number),
        category: optionalString(record.category),
        flag: optionalString(record.flag),
        scope: optionalString(record.scope),
        sector: optionalInt(record.sector),
        qualifying_phase: optionalInt(record.qualifying_phase),
        message,
      },
    };
  });
  indexed.sort(
    (left, right) =>
      Date.parse(String(left.row.date)) - Date.parse(String(right.row.date)) ||
      left.index - right.index,
  );
  const rows: JsonRecord[] = indexed.map((entry) => entry.row);

  const defaults = mapRaceControl(mapped, timeline, sessionStart);
  const hasStart = rows.some(
    (row) => row.category === "SessionStatus" && row.message === "SESSION STARTED",
  );
  const hasFinish = rows.some(
    (row) => row.category === "SessionStatus" && row.message === "SESSION FINISHED",
  );
  if (!hasStart && defaults[0] !== undefined) {
    rows.unshift(defaults[0]);
  }
  if (!hasFinish && defaults[1] !== undefined) {
    rows.push(defaults[1]);
  }
  return rows;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function requiredString(value: JsonRecord, field: string, source: string): string {
  const raw = value[field];
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new Error(`${source}.${field} must be a non-empty string`);
  }
  return raw;
}

function mapRaceControl(
  mapped: ReturnType<typeof mapRace>,
  timeline: LapTimeline,
  sessionStart: number,
): JsonRecord[] {
  const lastLap = Math.max(0, ...timeline.leaderAt.keys());
  const base = {
    session_key: mapped.sessionKey,
    meeting_key: mapped.sessionKey,
    driver_number: null,
    flag: null,
    scope: "Track",
    sector: null,
    qualifying_phase: null,
  };
  return [
    {
      ...base,
      date: new Date(sessionStart).toISOString(),
      lap_number: null,
      category: "SessionStatus",
      message: "SESSION STARTED",
    },
    {
      ...base,
      date: new Date(timeline.raceEnd).toISOString(),
      lap_number: lastLap > 0 ? lastLap : null,
      category: "SessionStatus",
      message: "SESSION FINISHED",
    },
  ];
}

function driverNumbers(race: JolpicaRace): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const result of race.Results ?? []) {
    const number = positiveInt(result.number);
    if (number !== null) {
      numbers.set(result.Driver.driverId, number);
    }
  }
  return numbers;
}

function timestamp(value: unknown, field: string): number {
  const parsed = typeof value === "string" ? Date.parse(value) : Number.NaN;
  if (!Number.isFinite(parsed)) {
    throw new Error(`${field} is not a valid timestamp`);
  }
  return parsed;
}

function requiredInt(value: unknown, field: string): number {
  const parsed = optionalInt(value);
  if (parsed === null) {
    throw new Error(`${field} is not an integer`);
  }
  return parsed;
}

function optionalInt(value: unknown): number | null {
  const parsed = numberOrNull(value);
  return parsed !== null && Number.isInteger(parsed) ? parsed : null;
}

function positiveInt(value: unknown): number | null {
  const parsed = optionalInt(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
