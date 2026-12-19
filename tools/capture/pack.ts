import { join } from "node:path";

import { packChecksum } from "./canonical.ts";
import {
  deriveProgressRows,
  deriveTrack,
  normalizeUtcTimestamp,
  type DerivedTrack,
  type RawLapRow,
  type RawLocationRow,
} from "./derive.ts";
import {
  readRawMeta,
  readRawSessionRows,
} from "./openf1.ts";

type Row = Record<string, unknown>;

export interface BuildPackOptions {
  race: string;
  rawDir: string;
  source?: "openf1" | "fastf1";
  sourceUrl?: string;
  license?: string;
  capturedAt?: string;
  progressIntervalMs?: number;
}

export interface BuildPackResult {
  pack: Row;
  summary: {
    sessionKey: number;
    race: string;
    drivers: number;
    laps: number;
    positions: number;
    stints: number;
    raceControl: number;
    weather: number;
    intervals: number;
    progress: number;
    trackPoints: number;
    sourceLap: DerivedTrack["sourceLap"];
  };
}

interface NormalizedLap extends RawLapRow {
  lap_duration: number;
  duration_sector_1: number | null;
  duration_sector_2: number | null;
  duration_sector_3: number | null;
  i1_speed: number | null;
  i2_speed: number | null;
  st_speed: number | null;
  is_pit_out_lap: boolean;
}

interface TimedRow {
  row: Row;
  ms: number;
}

const OPENF1_LICENSE =
  "OpenF1 historical data, non-commercial academic use";
const FASTF1_LICENSE =
  "FastF1-derived OpenF1 historical data, non-commercial academic use";
const DEFAULT_OPENF1_BASE_URL = "https://api.openf1.org/v1";
const RACE_NAMES: Record<string, string> = {
  Bahrain: "Bahrain Grand Prix",
  "Saudi Arabia": "Saudi Arabian Grand Prix",
  Australia: "Australian Grand Prix",
  Japan: "Japanese Grand Prix",
  China: "Chinese Grand Prix",
  Monaco: "Monaco Grand Prix",
  Canada: "Canadian Grand Prix",
  Spain: "Spanish Grand Prix",
  Austria: "Austrian Grand Prix",
  "United Kingdom": "British Grand Prix",
  Hungary: "Hungarian Grand Prix",
  Belgium: "Belgian Grand Prix",
  Netherlands: "Dutch Grand Prix",
  Azerbaijan: "Azerbaijan Grand Prix",
  Singapore: "Singapore Grand Prix",
  Mexico: "Mexico City Grand Prix",
  Brazil: "São Paulo Grand Prix",
  Qatar: "Qatar Grand Prix",
  "United Arab Emirates": "Abu Dhabi Grand Prix",
};
const LOCATION_RACE_NAMES: Record<string, string> = {
  Imola: "Emilia-Romagna Grand Prix",
  Miami: "Miami Grand Prix",
  Austin: "United States Grand Prix",
  "Las Vegas": "Las Vegas Grand Prix",
  Monza: "Italian Grand Prix",
};

export class BuildPackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BuildPackError";
  }
}

export async function buildPackFromRaw(
  options: BuildPackOptions,
): Promise<BuildPackResult> {
  if (!/^[a-z0-9_]+$/.test(options.race)) {
    throw new BuildPackError(
      "race must contain only lowercase letters, numbers, and underscores",
    );
  }
  const rawDir = options.rawDir;
  const sessionRows = await readRequired(rawDir, "session.json");
  const rawSession = sessionRows[0]!;
  const sessionKey = positiveIntOrNull(rawSession.session_key);
  if (sessionKey === null) {
    throw new BuildPackError("session.json is missing a positive session_key");
  }
  const meta = await readRawMeta(rawDir);
  const source =
    options.source ?? (meta?.source === "fastf1" ? "fastf1" : "openf1");
  const baseUrl =
    typeof meta?.baseUrl === "string"
      ? meta.baseUrl.replace(/\/+$/, "")
      : DEFAULT_OPENF1_BASE_URL;
  const capturedAt =
    normalizeUtcTimestamp(
      options.capturedAt ??
        (typeof meta?.capturedAt === "string" ? meta.capturedAt : ""),
    ) ?? new Date().toISOString();

  const rawDrivers = await readRequired(rawDir, "drivers.json");
  const drivers = normalizeDrivers(rawDrivers);
  const driverNumbers = new Set(
    drivers.map((driver) => Number(driver.driver_number)),
  );

  const rawLaps = await readRequired(rawDir, "laps.json");
  const laps = normalizeLaps(rawLaps);
  if (laps.length === 0) {
    throw new BuildPackError("laps.json contains no completed laps");
  }
  for (const lap of laps) {
    if (!driverNumbers.has(lap.driver_number)) {
      throw new BuildPackError(
        `lap references driver ${lap.driver_number}, which is not in drivers.json`,
      );
    }
  }
  const lapKeys = new Set(
    laps.map((lap) => `${lap.driver_number}:${lap.lap_number}`),
  );
  const maxLapByDriver = new Map<number, number>();
  for (const lap of laps) {
    maxLapByDriver.set(
      lap.driver_number,
      Math.max(maxLapByDriver.get(lap.driver_number) ?? 0, lap.lap_number),
    );
  }

  const rawStart = normalizeUtcTimestamp(textOrNull(rawSession.date_start) ?? "");
  const firstLapStarts = laps
    .filter((lap) => lap.lap_number === 1)
    .map((lap) => Date.parse(lap.date_start))
    .filter((value) => Number.isFinite(value));
  const startMs =
    firstLapStarts.length > 0
      ? Math.min(...firstLapStarts)
      : rawStart
        ? Date.parse(rawStart)
        : Number.NaN;
  if (!Number.isFinite(startMs)) {
    throw new BuildPackError("session start and first lap start are missing");
  }
  const start = iso(startMs);

  const calendar = await readRawSessionRows(rawDir, "calendar.json");
  const year = intOrNull(rawSession.year);
  if (year === null) {
    throw new BuildPackError("session.json is missing a year");
  }
  const round = roundForSession(calendar, sessionKey, year);

  const locationsByDriver = await readLocations(rawDir, [...driverNumbers]);
  const track = deriveTrack(laps, locationsByDriver, {
    width: 1000,
    height: 700,
    padding: 40,
    medianWindow: 5,
    simplifyEpsilon: 1.5,
  });
  const progress = deriveProgressRows(track.path, laps, locationsByDriver, {
    sampleIntervalMs: options.progressIntervalMs ?? 10_000,
    precision: 4,
    transform: track.transform,
  });

  const maxLapCompletion = laps.reduce(
    (latest, lap) =>
      Math.max(latest, Date.parse(lap.date_start) + lap.lap_duration * 1000),
    startMs,
  );
  const sessionRaceControl = normalizeRaceControl(
    await readRawSessionRows(rawDir, "race_control.json"),
    driverNumbers,
  ).filter((event) => event.ms >= startMs);
  const finishEvent = findFinishEvent(sessionRaceControl);
  const endMs =
    finishEvent === null
      ? maxLapCompletion
      : Math.max(maxLapCompletion, finishEvent.ms);
  const end = iso(endMs);
  const rawRaceControl = sessionRaceControl.filter(
    (event) => event.ms <= endMs,
  );

  const lastCompletions = lastCompletionByDriver(laps);
  const positions = buildPositions(
    await readRawSessionRows(rawDir, "position.json"),
    driverNumbers,
    laps,
    lastCompletions,
  );
  const intervals = buildIntervals(
    await readRawSessionRows(rawDir, "intervals.json"),
    driverNumbers,
    laps,
    lastCompletions,
  );
  const stints = buildStints(
    await readRawSessionRows(rawDir, "stints.json"),
    await readRawSessionRows(rawDir, "pit.json"),
    driverNumbers,
    lapKeys,
    maxLapByDriver,
  );
  const weather = buildWeather(
    await readRawSessionRows(rawDir, "weather.json"),
    startMs,
    endMs,
  );
  const raceControl = finalizeRaceControl(rawRaceControl, start, end, laps);

  const session: Row = {
    session_key: sessionKey,
    meeting_key: intOrNull(rawSession.meeting_key),
    year,
    round,
    track_source: "real",
    session_name: raceName(rawSession),
    session_type: textOrNull(rawSession.session_type) ?? "Race",
    country_name: textOrNull(rawSession.country_name),
    location: textOrNull(rawSession.location),
    circuit_short_name: textOrNull(rawSession.circuit_short_name),
    date_start: start,
    date_end: end,
    is_cancelled: rawSession.is_cancelled === true,
  };

  const provenance: Row = {
    source,
    sourceUrl:
      options.sourceUrl ??
      (source === "fastf1"
        ? "https://github.com/theOehrly/Fast-F1"
        : `${baseUrl}/sessions?session_key=${sessionKey}`),
    capturedAt,
    license:
      options.license ??
      (source === "fastf1" ? FASTF1_LICENSE : OPENF1_LICENSE),
    sha256: "",
  };

  const pack: Row = {
    schemaVersion: 2,
    race: options.race,
    provenance,
    session,
    drivers,
    laps,
    positions,
    stints,
    race_control: raceControl,
    weather,
    intervals,
    track: {
      source: "real",
      viewBox: track.viewBox,
      path: track.path,
    },
    progress,
  };
  provenance.sha256 = packChecksum(pack);

  return {
    pack,
    summary: {
      sessionKey,
      race: options.race,
      drivers: drivers.length,
      laps: laps.length,
      positions: positions.length,
      stints: stints.length,
      raceControl: raceControl.length,
      weather: weather.length,
      intervals: intervals.length,
      progress: progress.length,
      trackPoints: track.path.length,
      sourceLap: track.sourceLap,
    },
  };
}

function normalizeDrivers(rows: Row[]): Row[] {
  const seen = new Set<number>();
  const drivers: Row[] = [];
  for (const row of rows) {
    const driverNumber = positiveIntOrNull(row.driver_number);
    if (driverNumber === null) {
      throw new BuildPackError("drivers.json contains an invalid driver_number");
    }
    if (seen.has(driverNumber)) {
      throw new BuildPackError(`drivers.json contains duplicate driver ${driverNumber}`);
    }
    seen.add(driverNumber);
    const firstName = textOrNull(row.first_name);
    const lastName = textOrNull(row.last_name);
    const fullName =
      firstName && lastName ? `${firstName} ${lastName}` : textOrNull(row.full_name);
    drivers.push({
      driver_number: driverNumber,
      broadcast_name: textOrNull(row.broadcast_name),
      full_name: fullName,
      name_acronym: textOrNull(row.name_acronym),
      team_name: textOrNull(row.team_name),
      team_colour: colourOrNull(row.team_colour),
      first_name: firstName,
      last_name: lastName,
      headshot_url: textOrNull(row.headshot_url),
      country_code: textOrNull(row.country_code),
    });
  }
  drivers.sort(
    (left, right) => Number(left.driver_number) - Number(right.driver_number),
  );
  if (drivers.length === 0) {
    throw new BuildPackError("drivers.json contains no drivers");
  }
  return drivers;
}

function normalizeLaps(rows: Row[]): NormalizedLap[] {
  const byDriver = new Map<number, Map<number, Row>>();
  for (const row of rows) {
    const driverNumber = positiveIntOrNull(row.driver_number);
    const lapNumber = positiveIntOrNull(row.lap_number);
    if (driverNumber === null || lapNumber === null) {
      throw new BuildPackError("laps.json contains an invalid driver_number or lap_number");
    }
    const dateStart = normalizeUtcTimestamp(textOrNull(row.date_start) ?? "");
    if (dateStart === null) {
      throw new BuildPackError(
        `lap ${driverNumber}/${lapNumber} has an invalid date_start`,
      );
    }
    const driverLaps = byDriver.get(driverNumber) ?? new Map<number, Row>();
    if (driverLaps.has(lapNumber)) {
      throw new BuildPackError(`laps.json contains duplicate lap ${driverNumber}/${lapNumber}`);
    }
    driverLaps.set(lapNumber, row);
    byDriver.set(driverNumber, driverLaps);
  }

  const laps: NormalizedLap[] = [];
  for (const [driverNumber, driverLaps] of byDriver) {
    const maxLap = Math.max(...driverLaps.keys());
    for (let lapNumber = 1; lapNumber <= maxLap; lapNumber += 1) {
      const row = driverLaps.get(lapNumber);
      if (!row) {
        throw new BuildPackError(
          `laps for driver ${driverNumber} are not contiguous at lap ${lapNumber}`,
        );
      }
      const duration = positiveNumberOrNull(row.lap_duration);
      if (duration === null) {
        if (lapNumber !== maxLap) {
          throw new BuildPackError(
            `lap ${driverNumber}/${lapNumber} has no duration but is not the final lap`,
          );
        }
        continue;
      }
      laps.push({
        driver_number: driverNumber,
        lap_number: lapNumber,
        date_start: normalizeUtcTimestamp(textOrNull(row.date_start) ?? "")!,
        lap_duration: round(duration, 3),
        duration_sector_1: numberOrNull(row.duration_sector_1),
        duration_sector_2: numberOrNull(row.duration_sector_2),
        duration_sector_3: numberOrNull(row.duration_sector_3),
        i1_speed: numberOrNull(row.i1_speed),
        i2_speed: numberOrNull(row.i2_speed),
        st_speed: numberOrNull(row.st_speed),
        is_pit_out_lap: row.is_pit_out_lap === true,
      });
    }
  }
  laps.sort(
    (left, right) =>
      left.driver_number - right.driver_number ||
      left.lap_number - right.lap_number,
  );
  return laps;
}

function buildPositions(
  rows: Row[],
  driverNumbers: Set<number>,
  laps: NormalizedLap[],
  lastCompletions: Map<number, number>,
): Row[] {
  const byDriver = new Map<number, Array<{ ms: number; position: number }>>();
  for (const row of rows) {
    const driverNumber = intOrNull(row.driver_number);
    const position = positiveIntOrNull(row.position);
    const date = normalizeUtcTimestamp(textOrNull(row.date) ?? "");
    if (driverNumber === null || position === null || date === null) {
      continue;
    }
    if (!driverNumbers.has(driverNumber)) {
      throw new BuildPackError(
        `position references driver ${driverNumber}, which is not in drivers.json`,
      );
    }
    const samples = byDriver.get(driverNumber) ?? [];
    samples.push({ ms: Date.parse(date), position });
    byDriver.set(driverNumber, samples);
  }
  for (const samples of byDriver.values()) {
    samples.sort((left, right) => left.ms - right.ms);
  }

  const completions = leaderCompletions(laps);
  const finalLap = Math.max(0, ...completions.keys());
  const leaderFinal = completions.get(finalLap);
  const pointers = new Map<number, number>();
  const orderedDrivers = [...driverNumbers].sort((a, b) => a - b);
  const result: Row[] = [];
  for (let lapNumber = 1; lapNumber <= finalLap; lapNumber += 1) {
    const completion = completions.get(lapNumber);
    if (completion === undefined) {
      continue;
    }
    const date = iso(completion);
    for (const driverNumber of orderedDrivers) {
      const lastCompletion = lastCompletions.get(driverNumber);
      if (lastCompletion === undefined || lastCompletion < completion) {
        continue;
      }
      const samples = byDriver.get(driverNumber);
      if (!samples || samples.length === 0) {
        continue;
      }
      const sample = latestSample(samples, pointers, driverNumber, completion);
      if (sample) {
        result.push({
          date,
          driver_number: driverNumber,
          position: sample.position,
        });
      }
    }
  }
  if (leaderFinal !== undefined) {
    for (const driverNumber of orderedDrivers) {
      const lastCompletion = lastCompletions.get(driverNumber);
      if (lastCompletion === undefined || lastCompletion <= leaderFinal) {
        continue;
      }
      const samples = byDriver.get(driverNumber);
      if (!samples || samples.length === 0) {
        continue;
      }
      const sample = latestSample(
        samples,
        pointers,
        driverNumber,
        lastCompletion,
      );
      if (sample) {
        result.push({
          date: iso(lastCompletion),
          driver_number: driverNumber,
          position: sample.position,
        });
      }
    }
  }
  result.sort(
    (left, right) =>
      Date.parse(String(left.date)) - Date.parse(String(right.date)) ||
      Number(left.driver_number) - Number(right.driver_number),
  );
  return result;
}

function buildIntervals(
  rows: Row[],
  driverNumbers: Set<number>,
  laps: NormalizedLap[],
  lastCompletions: Map<number, number>,
): Row[] {
  const byDriver = new Map<
    number,
    Array<{ ms: number; gap: number | null; interval: number | null }>
  >();
  for (const row of rows) {
    const driverNumber = intOrNull(row.driver_number);
    const date = normalizeUtcTimestamp(textOrNull(row.date) ?? "");
    if (driverNumber === null || date === null) {
      continue;
    }
    if (!driverNumbers.has(driverNumber)) {
      throw new BuildPackError(
        `interval references driver ${driverNumber}, which is not in drivers.json`,
      );
    }
    const samples = byDriver.get(driverNumber) ?? [];
    samples.push({
      ms: Date.parse(date),
      gap: numberOrNull(row.gap_to_leader),
      interval: numberOrNull(row.interval),
    });
    byDriver.set(driverNumber, samples);
  }
  for (const samples of byDriver.values()) {
    samples.sort((left, right) => left.ms - right.ms);
  }

  const completions = leaderCompletions(laps);
  const finalLap = Math.max(0, ...completions.keys());
  const leaderFinal = completions.get(finalLap);
  const pointers = new Map<number, number>();
  const orderedDrivers = [...driverNumbers].sort((a, b) => a - b);
  const result: Row[] = [];
  for (let lapNumber = 1; lapNumber <= finalLap; lapNumber += 1) {
    const completion = completions.get(lapNumber);
    if (completion === undefined) {
      continue;
    }
    const date = iso(completion);
    for (const driverNumber of orderedDrivers) {
      const lastCompletion = lastCompletions.get(driverNumber);
      if (lastCompletion === undefined || lastCompletion < completion) {
        continue;
      }
      const samples = byDriver.get(driverNumber);
      if (!samples || samples.length === 0) {
        continue;
      }
      const sample = latestSample(samples, pointers, driverNumber, completion);
      if (!sample || (sample.gap === null && sample.interval === null)) {
        continue;
      }
      result.push({
        date,
        driver_number: driverNumber,
        gap_to_leader: sample.gap,
        interval: sample.interval,
      });
    }
  }
  if (leaderFinal !== undefined) {
    for (const driverNumber of orderedDrivers) {
      const lastCompletion = lastCompletions.get(driverNumber);
      if (lastCompletion === undefined || lastCompletion <= leaderFinal) {
        continue;
      }
      const samples = byDriver.get(driverNumber);
      if (!samples || samples.length === 0) {
        continue;
      }
      const sample = latestSample(
        samples,
        pointers,
        driverNumber,
        lastCompletion,
      );
      if (!sample || (sample.gap === null && sample.interval === null)) {
        continue;
      }
      result.push({
        date: iso(lastCompletion),
        driver_number: driverNumber,
        gap_to_leader: sample.gap,
        interval: sample.interval,
      });
    }
  }
  result.sort(
    (left, right) =>
      Date.parse(String(left.date)) - Date.parse(String(right.date)) ||
      Number(left.driver_number) - Number(right.driver_number),
  );
  return result;
}

function buildStints(
  rows: Row[],
  pitRows: Row[],
  driverNumbers: Set<number>,
  lapKeys: Set<string>,
  maxLapByDriver: Map<number, number>,
): Row[] {
  const stints: Row[] = [];
  for (const row of rows) {
    const driverNumber = intOrNull(row.driver_number);
    const start = positiveIntOrNull(row.lap_start);
    if (driverNumber === null || start === null) {
      continue;
    }
    if (!driverNumbers.has(driverNumber)) {
      throw new BuildPackError(
        `stint references driver ${driverNumber}, which is not in drivers.json`,
      );
    }
    if (!lapKeys.has(`${driverNumber}:${start}`)) {
      continue;
    }
    const maxLap = maxLapByDriver.get(driverNumber);
    let end = positiveIntOrNull(row.lap_end) ?? maxLap ?? start;
    if (maxLap !== undefined && end > maxLap) {
      end = maxLap;
    }
    if (end < start) {
      continue;
    }
    const compound = textOrNull(row.compound)?.trim().toLowerCase() || "unknown";
    stints.push({
      driver_number: driverNumber,
      stint_number:
        positiveIntOrNull(row.stint_number) ??
        stints.filter((stint) => stint.driver_number === driverNumber).length + 1,
      lap_start: start,
      lap_end: end,
      compound,
      tyre_age_at_start: intOrNull(row.tyre_age_at_start),
    });
  }

  if (stints.length === 0) {
    const stopsByDriver = new Map<number, number[]>();
    for (const row of pitRows) {
      const driverNumber = intOrNull(row.driver_number);
      const lap = positiveIntOrNull(row.lap_number);
      if (driverNumber === null || lap === null) {
        continue;
      }
      const stops = stopsByDriver.get(driverNumber) ?? [];
      stops.push(lap);
      stopsByDriver.set(driverNumber, stops);
    }
    for (const driverNumber of [...driverNumbers].sort((a, b) => a - b)) {
      const maxLap = maxLapByDriver.get(driverNumber);
      if (maxLap === undefined) {
        continue;
      }
      const stops = [...new Set(stopsByDriver.get(driverNumber) ?? [])]
        .filter((lap) => lap >= 1 && lap < maxLap)
        .sort((a, b) => a - b);
      let start = 1;
      let stintNumber = 1;
      for (const stop of stops) {
        if (stop < start) {
          continue;
        }
        stints.push({
          driver_number: driverNumber,
          stint_number: stintNumber,
          lap_start: start,
          lap_end: stop,
          compound: "unknown",
          tyre_age_at_start: 0,
        });
        start = stop + 1;
        stintNumber += 1;
      }
      if (start <= maxLap) {
        stints.push({
          driver_number: driverNumber,
          stint_number: stintNumber,
          lap_start: start,
          lap_end: maxLap,
          compound: "unknown",
          tyre_age_at_start: 0,
        });
      }
    }
  }

  stints.sort(
    (left, right) =>
      Number(left.driver_number) - Number(right.driver_number) ||
      Number(left.lap_start) - Number(right.lap_start) ||
      Number(left.stint_number) - Number(right.stint_number),
  );
  const lastByDriver = new Map<number, Row>();
  for (const stint of stints) {
    const driverNumber = Number(stint.driver_number);
    const previous = lastByDriver.get(driverNumber);
    if (previous && Number(stint.lap_start) <= Number(previous.lap_end)) {
      throw new BuildPackError(
        `stints for driver ${driverNumber} overlap at lap ${String(stint.lap_start)}`,
      );
    }
    lastByDriver.set(driverNumber, stint);
  }
  return stints;
}

function buildWeather(rows: Row[], startMs: number, endMs: number): Row[] {
  const normalized: TimedRow[] = [];
  for (const row of rows) {
    const date = normalizeUtcTimestamp(textOrNull(row.date) ?? "");
    if (date === null) {
      continue;
    }
    normalized.push({
      ms: Date.parse(date),
      row: {
        date,
        air_temp: numberOrNull(row.air_temperature),
        track_temp: numberOrNull(row.track_temperature),
        rainfall: rainfallOrNull(row.rainfall),
        humidity: numberOrNull(row.humidity),
        wind_speed: numberOrNull(row.wind_speed),
        wind_direction: numberOrNull(row.wind_direction),
      },
    });
  }
  normalized.sort((left, right) => left.ms - right.ms);
  if (normalized.length === 0) {
    return [];
  }

  const baseline = [...normalized]
    .reverse()
    .find((sample) => sample.ms <= startMs);
  const byDate = new Map<string, Row>();
  if (baseline) {
    byDate.set(iso(startMs), { ...baseline.row, date: iso(startMs) });
  }
  for (const sample of normalized) {
    if (sample.ms > startMs && sample.ms <= endMs) {
      byDate.set(String(sample.row.date), sample.row);
    }
  }
  return [...byDate.values()].sort(
    (left, right) => Date.parse(String(left.date)) - Date.parse(String(right.date)),
  );
}

function normalizeRaceControl(
  rows: Row[],
  driverNumbers: Set<number>,
): TimedRow[] {
  const normalized: TimedRow[] = [];
  for (const row of rows) {
    const date = normalizeUtcTimestamp(textOrNull(row.date) ?? "");
    const message = textOrNull(row.message)?.trim();
    if (date === null || !message) {
      continue;
    }
    const driverNumber = intOrNull(row.driver_number);
    if (driverNumber !== null && !driverNumbers.has(driverNumber)) {
      throw new BuildPackError(
        `race_control references driver ${driverNumber}, which is not in drivers.json`,
      );
    }
    normalized.push({
      ms: Date.parse(date),
      row: {
        date,
        driver_number: driverNumber,
        lap_number: intOrNull(row.lap_number),
        category: textOrNull(row.category),
        flag: textOrNull(row.flag),
        scope: textOrNull(row.scope),
        sector: intOrNull(row.sector),
        qualifying_phase: intOrNull(row.qualifying_phase),
        message,
      },
    });
  }
  normalized.sort(
    (left, right) =>
      left.ms - right.ms ||
      Number(intOrNull(left.row.driver_number) ?? 0) -
        Number(intOrNull(right.row.driver_number) ?? 0),
  );
  return normalized;
}

function finalizeRaceControl(
  events: TimedRow[],
  start: string,
  end: string,
  laps: NormalizedLap[],
): Row[] {
  const rows = events.map((event) => event.row);
  const hasStart = rows.some((row) =>
    String(row.message).toUpperCase().includes("SESSION STARTED"),
  );
  if (!hasStart) {
    rows.push({
      date: start,
      driver_number: null,
      lap_number: 1,
      category: "SessionStatus",
      flag: null,
      scope: "Track",
      sector: null,
      qualifying_phase: null,
      message: "SESSION STARTED",
    });
  }
  const hasFinish = rows.some((row) =>
    String(row.message).toUpperCase().includes("SESSION FINISHED"),
  );
  if (!hasFinish) {
    const lastLap = laps.reduce(
      (latest, lap) => Math.max(latest, lap.lap_number),
      1,
    );
    rows.push({
      date: end,
      driver_number: null,
      lap_number: lastLap,
      category: "SessionStatus",
      flag: null,
      scope: "Track",
      sector: null,
      qualifying_phase: null,
      message: "SESSION FINISHED",
    });
  }
  return rows.sort(
    (left, right) =>
      Date.parse(String(left.date)) - Date.parse(String(right.date)) ||
      Number(intOrNull(left.driver_number) ?? 0) -
        Number(intOrNull(right.driver_number) ?? 0),
  );
}

async function readLocations(
  rawDir: string,
  driverNumbers: number[],
): Promise<Map<number, RawLocationRow[]>> {
  const result = new Map<number, RawLocationRow[]>();
  for (const driverNumber of [...driverNumbers].sort((a, b) => a - b)) {
    const rows = await readRawSessionRows(rawDir, `location_${driverNumber}.json`);
    const samples: RawLocationRow[] = [];
    for (const row of rows) {
      const date = normalizeUtcTimestamp(textOrNull(row.date) ?? "");
      const x = numberOrNull(row.x);
      const y = numberOrNull(row.y);
      if (date === null || x === null || y === null) {
        continue;
      }
      samples.push({
        driver_number: driverNumber,
        date,
        x,
        y,
      });
    }
    samples.sort(
      (left, right) => Date.parse(left.date) - Date.parse(right.date),
    );
    result.set(driverNumber, samples);
  }
  return result;
}

function leaderCompletions(laps: NormalizedLap[]): Map<number, number> {
  const completions = new Map<number, number>();
  for (const lap of laps) {
    const completion = Date.parse(lap.date_start) + lap.lap_duration * 1000;
    const current = completions.get(lap.lap_number);
    if (current === undefined || completion < current) {
      completions.set(lap.lap_number, completion);
    }
  }
  return completions;
}

function lastCompletionByDriver(laps: NormalizedLap[]): Map<number, number> {
  const completions = new Map<number, number>();
  for (const lap of laps) {
    const completion = Date.parse(lap.date_start) + lap.lap_duration * 1000;
    completions.set(
      lap.driver_number,
      Math.max(completions.get(lap.driver_number) ?? 0, completion),
    );
  }
  return completions;
}

function latestSample<T extends { ms: number }>(
  samples: T[],
  pointers: Map<number, number>,
  driverNumber: number,
  time: number,
): T | undefined {
  let pointer = pointers.get(driverNumber) ?? -1;
  while (pointer + 1 < samples.length && samples[pointer + 1]!.ms <= time) {
    pointer += 1;
  }
  pointers.set(driverNumber, pointer);
  return pointer >= 0 ? samples[pointer] : undefined;
}

function findFinishEvent(events: TimedRow[]): TimedRow | null {
  for (const event of events) {
    const message = String(event.row.message).toUpperCase();
    const flag = String(event.row.flag ?? "").toUpperCase();
    if (
      message.includes("CHEQUERED") ||
      message.includes("SESSION FINISHED") ||
      flag === "CHEQUERED"
    ) {
      return event;
    }
  }
  return null;
}

function roundForSession(
  calendar: Row[],
  sessionKey: number,
  year: number,
): number {
  const races = calendar
    .filter((row) => {
      if (
        row.session_type !== "Race" ||
        row.is_cancelled === true ||
        intOrNull(row.year) !== year
      ) {
        return false;
      }
      const name = textOrNull(row.session_name);
      return name === null || name === "Race";
    })
    .sort(
      (left, right) =>
        Date.parse(String(left.date_start)) - Date.parse(String(right.date_start)),
    );
  const index = races.findIndex(
    (row) => intOrNull(row.session_key) === sessionKey,
  );
  if (index < 0) {
    throw new BuildPackError(
      `calendar.json has no race session ${sessionKey} for ${year}`,
    );
  }
  return index + 1;
}

function raceName(session: Row): string {
  const provided = textOrNull(session.session_name);
  if (provided && provided !== "Race" && provided !== "Sprint") {
    return provided;
  }
  const location = textOrNull(session.location);
  if (location && LOCATION_RACE_NAMES[location]) {
    return LOCATION_RACE_NAMES[location]!;
  }
  const country = textOrNull(session.country_name);
  if (country && RACE_NAMES[country]) {
    return RACE_NAMES[country]!;
  }
  return country ? `${country} Grand Prix` : "Race";
}

async function readRequired(rawDir: string, name: string): Promise<Row[]> {
  const rows = await readRawSessionRows(rawDir, name);
  if (rows.length === 0) {
    throw new BuildPackError(`capture cache is missing ${join(rawDir, name)}`);
  }
  return rows;
}

function colourOrNull(value: unknown): string | null {
  const text = textOrNull(value)?.replace(/^#/, "");
  return text && /^[0-9a-f]{6}$/i.test(text) ? text.toUpperCase() : null;
}

function rainfallOrNull(value: unknown): number | null {
  if (value === true) {
    return 1;
  }
  if (value === false) {
    return 0;
  }
  const number = numberOrNull(value);
  return number === 0 || number === 1 ? number : null;
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function positiveNumberOrNull(value: unknown): number | null {
  const number = numberOrNull(value);
  return number !== null && number > 0 ? number : null;
}

function intOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function positiveIntOrNull(value: unknown): number | null {
  const parsed = intOrNull(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

function iso(milliseconds: number): string {
  return new Date(milliseconds).toISOString();
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
