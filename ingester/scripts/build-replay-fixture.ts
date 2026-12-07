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

interface LapStarts {
  starts: Map<number, number>;
  end: number;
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
  const lapStarts = buildLapStarts(mapped.laps, sessionStart);
  const numbers = driverNumbers(race);
  const positions = mapPositions(race, mapped, numbers, lapStarts);
  const raceControl = mapRaceControl(mapped, lapStarts, sessionStart);
  const fixture = {
    schemaVersion: 1,
    race: options.race,
    session: {
      ...mapped.session,
      session_name: race.raceName,
      is_cancelled: false,
    },
    drivers: mapped.drivers,
    stints: mapped.stints,
    laps: mapLaps(mapped.laps, lapStarts),
    positions,
    race_control: raceControl,
  };

  await writeFile(options.output, `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
  process.stdout.write(
    `wrote ${options.output}: ${mapped.drivers.length} drivers, ${fixture.laps.length} laps, ${positions.length} positions, ${mapped.stints.length} stints\n`,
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

function buildLapStarts(laps: JsonRecord[], sessionStart: number): LapStarts {
  const byLap = new Map<number, JsonRecord[]>();
  for (const lap of laps) {
    const lapNumber = optionalInt(lap.lap_number);
    if (lapNumber === null) {
      continue;
    }
    const rows = byLap.get(lapNumber) ?? [];
    rows.push(lap);
    byLap.set(lapNumber, rows);
  }

  const starts = new Map<number, number>();
  let elapsed = 0;
  for (const lapNumber of [...byLap.keys()].sort((left, right) => left - right)) {
    starts.set(lapNumber, sessionStart + elapsed);
    const durations = (byLap.get(lapNumber) ?? [])
      .map((lap) => numberOrNull(lap.lap_duration))
      .filter((duration): duration is number => duration !== null && duration > 0)
      .sort((left, right) => left - right);
    const representative = durations[Math.floor(durations.length / 2)] ?? 90;
    elapsed += Math.round(representative * 1000);
  }
  return { starts, end: sessionStart + elapsed };
}

function mapLaps(laps: JsonRecord[], lapStarts: LapStarts): JsonRecord[] {
  return laps.map((lap) => {
    const lapNumber = requiredInt(lap.lap_number, "lap.lap_number");
    const start = lapStarts.starts.get(lapNumber);
    if (start === undefined) {
      throw new Error(`lap ${lapNumber} has no start time`);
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
  lapStarts: LapStarts,
): JsonRecord[] {
  const rows: JsonRecord[] = [];
  for (const lap of race.Laps ?? []) {
    const lapNumber = optionalInt(lap.number);
    const start = lapNumber === null ? undefined : lapStarts.starts.get(lapNumber);
    if (lapNumber === null || start === undefined) {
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
        date: new Date(start).toISOString(),
        driver_number: driverNumber,
        position,
      });
    }
  }

  const finalDate = new Date(lapStarts.end).toISOString();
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

function mapRaceControl(
  mapped: ReturnType<typeof mapRace>,
  lapStarts: LapStarts,
  sessionStart: number,
): JsonRecord[] {
  const lastLap = Math.max(0, ...lapStarts.starts.keys());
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
      date: new Date(lapStarts.end).toISOString(),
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
