import type {
  JolpicaDriver,
  JolpicaPitStop,
  JolpicaRace,
  JolpicaResult,
  MappedRace,
} from "./types";

export class JolpicaMappingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JolpicaMappingError";
  }
}

export function mapRace(
  race: JolpicaRace,
  year: number,
  seasonDrivers: JolpicaDriver[],
): MappedRace {
  const round = integer(race.round);
  if (round === null || round < 1) {
    throw new JolpicaMappingError(`invalid round: ${String(race.round)}`);
  }
  const sessionKey = year * 1000 + round;
  const results = race.Results ?? [];
  const numbers = driverNumbers(race, seasonDrivers);
  const session = mapSession(race, year, sessionKey);
  const drivers = mapDrivers(race, sessionKey, numbers);
  const maxLaps = maxLapsByDriverFromTimings(race, numbers);
  const overallMaxLap = Math.max(0, ...maxLaps.values());
  const letPitLaps = pitLapsByDriver(race.PitStops ?? [], numbers);
  const laps = mapLaps(race, sessionKey, numbers, letPitLaps);
  const positions = mapPositions(
    race,
    sessionKey,
    numbers,
    results,
    maxLaps,
    overallMaxLap,
  );
  const stints = mapStints(sessionKey, numbers, letPitLaps, maxLaps);
  const events = mapPitStopEvents(race, sessionKey, numbers);

  return { sessionKey, session, drivers, laps, positions, stints, events };
}

export function mapSession(
  race: JolpicaRace,
  year: number,
  sessionKey: number,
): Record<string, unknown> {
  return {
    session_key: sessionKey,
    meeting_key: sessionKey,
    year,
    round: integer(race.round),
    session_name: "Race",
    session_type: "Race",
    country_name: race.Circuit.Location.country ?? null,
    location: race.Circuit.Location.locality ?? null,
    circuit_short_name: race.Circuit.circuitName ?? null,
    date_start: dateTime(race.date, race.time),
    date_end: null,
    is_cancelled: 0,
  };
}

export function mapDrivers(
  race: JolpicaRace,
  sessionKey: number,
  numbers: Map<string, number>,
): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  const seen = new Set<number>();

  for (const result of race.Results ?? []) {
    const driverId = result.Driver.driverId;
    const number = numbers.get(driverId);
    if (number === undefined || seen.has(number)) {
      continue;
    }
    seen.add(number);
    const driver = result.Driver;
    const fullName = fullDriverName(driver);
    rows.push({
      session_key: sessionKey,
      meeting_key: sessionKey,
      driver_number: number,
      broadcast_name: fullName,
      full_name: fullName,
      name_acronym: driver.code ?? acronym(driver.familyName ?? driverId),
      team_name: result.Constructor?.name ?? null,
      team_colour: null,
      first_name: driver.givenName ?? null,
      last_name: driver.familyName ?? null,
      headshot_url: null,
      country_code: null,
    });
  }
  return rows;
}

export function mapLaps(
  race: JolpicaRace,
  sessionKey: number,
  numbers: Map<string, number>,
  pitLaps: Map<number, number[]>,
): Record<string, unknown>[] {
  const pitOutLaps = new Set<string>();
  for (const [driverNumber, laps] of pitLaps) {
    for (const lap of laps) {
      pitOutLaps.add(`${driverNumber}:${lap + 1}`);
    }
  }

  const rows: Record<string, unknown>[] = [];
  for (const lap of race.Laps ?? []) {
    const lapNumber = integer(lap.number);
    if (lapNumber === null) {
      continue;
    }
    for (const timing of lap.Timings ?? []) {
      const driverNumber = numbers.get(timing.driverId);
      if (driverNumber === undefined) {
        continue;
      }
      rows.push({
        session_key: sessionKey,
        driver_number: driverNumber,
        lap_number: lapNumber,
        meeting_key: sessionKey,
        date_start: null,
        lap_duration: parseLapTime(timing.time),
        duration_sector_1: null,
        duration_sector_2: null,
        duration_sector_3: null,
        i1_speed: null,
        i2_speed: null,
        st_speed: null,
        is_pit_out_lap: pitOutLaps.has(`${driverNumber}:${lapNumber}`) ? 1 : 0,
        segments_sector_1: null,
        segments_sector_2: null,
        segments_sector_3: null,
      });
    }
  }
  return rows;
}

export function mapPositions(
  race: JolpicaRace,
  sessionKey: number,
  numbers: Map<string, number>,
  results: JolpicaResult[],
  maxLaps: Map<number, number>,
  overallMaxLap: number,
): Record<string, unknown>[] {
  const base = raceTimestamp(race);
  const rows: Record<string, unknown>[] = [];

  for (const lap of race.Laps ?? []) {
    const lapNumber = integer(lap.number);
    if (lapNumber === null) {
      continue;
    }
    for (const timing of lap.Timings ?? []) {
      const driverNumber = numbers.get(timing.driverId);
      const position = integer(timing.position);
      if (driverNumber === undefined || position === null || position < 1) {
        continue;
      }
      rows.push({
        session_key: sessionKey,
        driver_number: driverNumber,
        date: isoAt(base, lapNumber),
        meeting_key: sessionKey,
        position,
      });
    }
  }

  for (const result of results) {
    const driverNumber = numbers.get(result.Driver.driverId);
    const position = integer(result.position);
    if (driverNumber === undefined || position === null || position < 1) {
      continue;
    }
    const finalLap = (maxLaps.get(driverNumber) ?? overallMaxLap) + 1;
    rows.push({
      session_key: sessionKey,
      driver_number: driverNumber,
      date: isoAt(base, finalLap),
      meeting_key: sessionKey,
      position,
    });
  }
  return rows;
}

export function mapStints(
  sessionKey: number,
  numbers: Map<string, number>,
  pitLaps: Map<number, number[]>,
  maxLaps: Map<number, number>,
): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];

  for (const [driverNumber, totalLaps] of maxLaps) {
    if (totalLaps < 1) {
      continue;
    }
    const stops = pitLaps.get(driverNumber) ?? [];
    let start = 1;
    let stintNumber = 1;
    for (const pitLap of [...new Set(stops)].sort((a, b) => a - b)) {
      if (pitLap < start || pitLap > totalLaps) {
        continue;
      }
      rows.push({
        session_key: sessionKey,
        driver_number: driverNumber,
        stint_number: stintNumber,
        meeting_key: sessionKey,
        lap_start: start,
        lap_end: pitLap,
        compound: "unknown",
        tyre_age_at_start: 0,
      });
      stintNumber += 1;
      start = pitLap + 1;
    }
    if (start <= totalLaps) {
      rows.push({
        session_key: sessionKey,
        driver_number: driverNumber,
        stint_number: stintNumber,
        meeting_key: sessionKey,
        lap_start: start,
        lap_end: totalLaps,
        compound: "unknown",
        tyre_age_at_start: 0,
      });
    }
  }
  return rows;
}

export function mapPitStopEvents(
  race: JolpicaRace,
  sessionKey: number,
  numbers: Map<string, number>,
): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  for (const stop of race.PitStops ?? []) {
    const driverNumber = numbers.get(stop.driverId);
    const lap = integer(stop.lap);
    if (driverNumber === undefined || lap === null) {
      continue;
    }
    rows.push({
      session_key: sessionKey,
      meeting_key: sessionKey,
      date: pitStopDateTime(race, stop.time),
      driver_number: driverNumber,
      lap_number: lap,
      category: "PitStop",
      flag: null,
      scope: "Driver",
      sector: null,
      qualifying_phase: null,
      message: pitStopMessage(stop),
    });
  }
  return rows;
}

export function parseLapTime(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") {
    return null;
  }
  const parts = value.trim().split(":");
  if (parts.length > 3) {
    return null;
  }
  let seconds = 0;
  for (const part of parts) {
    const parsed = Number(part);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return null;
    }
    seconds = seconds * 60 + parsed;
  }
  return seconds;
}

function driverNumbers(
  race: JolpicaRace,
  seasonDrivers: JolpicaDriver[],
): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const driver of seasonDrivers) {
    const number = positiveInteger(driver.permanentNumber);
    if (number !== null) {
      numbers.set(driver.driverId, number);
    }
  }
  for (const result of race.Results ?? []) {
    const number = positiveInteger(result.number);
    if (number !== null) {
      numbers.set(result.Driver.driverId, number);
    }
  }
  return numbers;
}

function pitLapsByDriver(
  stops: JolpicaPitStop[],
  numbers: Map<string, number>,
): Map<number, number[]> {
  const byDriver = new Map<number, number[]>();
  for (const stop of stops) {
    const driverNumber = numbers.get(stop.driverId);
    const lap = integer(stop.lap);
    if (driverNumber === undefined || lap === null || lap < 1) {
      continue;
    }
    const laps = byDriver.get(driverNumber) ?? [];
    laps.push(lap);
    byDriver.set(driverNumber, laps);
  }
  return byDriver;
}

function maxLapsByDriverFromTimings(
  race: JolpicaRace,
  numbers: Map<string, number>,
): Map<number, number> {
  const max = new Map<number, number>();
  for (const lap of race.Laps ?? []) {
    const lapNumber = integer(lap.number);
    if (lapNumber === null) {
      continue;
    }
    for (const timing of lap.Timings ?? []) {
      const driverNumber = numbers.get(timing.driverId);
      if (driverNumber === undefined) {
        continue;
      }
      max.set(driverNumber, Math.max(max.get(driverNumber) ?? 0, lapNumber));
    }
  }
  return max;
}

function pitStopMessage(stop: JolpicaPitStop): string {
  const duration =
    stop.duration === undefined || stop.duration.trim() === ""
      ? "unknown"
      : `${stop.duration}s`;
  return `Pit stop ${stop.stop || "?"}: ${duration}`;
}

function fullDriverName(driver: JolpicaDriver): string {
  const parts = [driver.givenName, driver.familyName].filter(
    (part): part is string => typeof part === "string" && part.trim() !== "",
  );
  return parts.length > 0 ? parts.join(" ") : driver.driverId;
}

function acronym(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase();
}

function dateTime(date: string, time: string | undefined): string | null {
  if (!date) {
    return null;
  }
  if (!time) {
    return `${date}T00:00:00Z`;
  }
  return `${date}T${normalizeTime(time)}`;
}

function normalizeTime(time: string): string {
  return /([zZ]|[+-]\d{2}:?\d{2})$/.test(time) ? time : `${time}Z`;
}

function raceTimestamp(race: JolpicaRace): number {
  const parsed = Date.parse(dateTime(race.date, race.time) ?? "");
  return Number.isFinite(parsed) ? parsed : Date.UTC(1970, 0, 1);
}

function isoAt(base: number, seconds: number): string {
  return new Date(base + seconds * 1000).toISOString();
}

function pitStopDateTime(race: JolpicaRace, time: string | undefined): string {
  const date = race.date || "1970-01-01";
  if (!time) {
    return `${date}T00:00:00Z`;
  }
  return `${date}T${normalizeTime(time)}`;
}

function positiveInteger(value: unknown): number | null {
  const parsed = integer(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

function integer(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}
