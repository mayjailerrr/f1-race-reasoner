import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { COMPOUNDS, utcNow } from "./db";
import type { JsonRecord } from "./types";

export class Store {
  readonly db: DatabaseSync;
  readonly source: string;

  constructor(db: DatabaseSync, source = "live") {
    this.db = db;
    this.source = source;
  }

  begin(): void {
    this.db.exec("BEGIN");
  }

  commit(): void {
    this.db.exec("COMMIT");
  }

  rollback(): void {
    this.db.exec("ROLLBACK");
  }

  close(): void {
    this.db.close();
  }

  upsertSession(record: JsonRecord): void {
    this.db
      .prepare(
        `
        INSERT INTO session (
            session_key, meeting_key, year, round, track_source,
            session_name, session_type, country_name, location,
            circuit_short_name, date_start, date_end, is_cancelled,
            source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_key) DO UPDATE SET
            meeting_key = excluded.meeting_key,
            year = excluded.year,
            round = excluded.round,
            track_source = excluded.track_source,
            session_name = excluded.session_name,
            session_type = excluded.session_type,
            country_name = excluded.country_name,
            location = excluded.location,
            circuit_short_name = excluded.circuit_short_name,
            date_start = excluded.date_start,
            date_end = excluded.date_end,
            is_cancelled = excluded.is_cancelled,
            source = excluded.source,
            updated_at = excluded.updated_at
        `,
      )
      .run(
        requiredInt(record, "session_key"),
        intOrNull(record.meeting_key),
        intOrNull(record.year),
        intOrNull(record.round),
        textOrNull(record.track_source),
        textOrNull(record.session_name),
        textOrNull(record.session_type),
        textOrNull(record.country_name),
        textOrNull(record.location),
        textOrNull(record.circuit_short_name),
        textOrNull(record.date_start),
        textOrNull(record.date_end),
        boolToInt(record.is_cancelled),
        this.source,
        utcNow(),
      );
  }

  upsertDrivers(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO driver (
          session_key, driver_number, meeting_key, broadcast_name, full_name,
          name_acronym, team_name, team_colour, first_name, last_name,
          headshot_url, country_code, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key, driver_number) DO UPDATE SET
          meeting_key = excluded.meeting_key,
          broadcast_name = excluded.broadcast_name,
          full_name = excluded.full_name,
          name_acronym = excluded.name_acronym,
          team_name = excluded.team_name,
          team_colour = excluded.team_colour,
          first_name = excluded.first_name,
          last_name = excluded.last_name,
          headshot_url = excluded.headshot_url,
          country_code = excluded.country_code,
          updated_at = excluded.updated_at
    `);
    const now = utcNow();
    let count = 0;
    for (const record of records) {
      const driverNumber = intOrNull(record.driver_number);
      if (driverNumber === null) {
        continue;
      }
      statement.run(
        sessionKey,
        driverNumber,
        intOrNull(record.meeting_key),
        textOrNull(record.broadcast_name),
        textOrNull(record.full_name),
        textOrNull(record.name_acronym),
        textOrNull(record.team_name),
        textOrNull(record.team_colour),
        textOrNull(record.first_name),
        textOrNull(record.last_name),
        textOrNull(record.headshot_url),
        textOrNull(record.country_code),
        now,
      );
      count += 1;
    }
    return count;
  }

  upsertLaps(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO lap (
          session_key, driver_number, lap_number, meeting_key, date_start,
          lap_duration, duration_sector_1, duration_sector_2,
          duration_sector_3, i1_speed, i2_speed, st_speed, is_pit_out_lap,
          segments_sector_1, segments_sector_2, segments_sector_3, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key, driver_number, lap_number) DO UPDATE SET
          meeting_key = excluded.meeting_key,
          date_start = excluded.date_start,
          lap_duration = excluded.lap_duration,
          duration_sector_1 = excluded.duration_sector_1,
          duration_sector_2 = excluded.duration_sector_2,
          duration_sector_3 = excluded.duration_sector_3,
          i1_speed = excluded.i1_speed,
          i2_speed = excluded.i2_speed,
          st_speed = excluded.st_speed,
          is_pit_out_lap = excluded.is_pit_out_lap,
          segments_sector_1 = excluded.segments_sector_1,
          segments_sector_2 = excluded.segments_sector_2,
          segments_sector_3 = excluded.segments_sector_3,
          updated_at = excluded.updated_at
    `);
    const now = utcNow();
    let count = 0;
    for (const record of records) {
      const driverNumber = intOrNull(record.driver_number);
      const lapNumber = intOrNull(record.lap_number);
      if (driverNumber === null || lapNumber === null) {
        continue;
      }
      statement.run(
        sessionKey,
        driverNumber,
        lapNumber,
        intOrNull(record.meeting_key),
        textOrNull(record.date_start),
        floatOrNull(record.lap_duration),
        floatOrNull(record.duration_sector_1),
        floatOrNull(record.duration_sector_2),
        floatOrNull(record.duration_sector_3),
        floatOrNull(record.i1_speed),
        floatOrNull(record.i2_speed),
        floatOrNull(record.st_speed),
        boolToInt(record.is_pit_out_lap),
        jsonArray(record.segments_sector_1),
        jsonArray(record.segments_sector_2),
        jsonArray(record.segments_sector_3),
        now,
      );
      count += 1;
    }
    return count;
  }

  upsertPositions(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO "position" (
          session_key, driver_number, date, meeting_key, position, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key, driver_number, date) DO UPDATE SET
          meeting_key = excluded.meeting_key,
          position = excluded.position,
          updated_at = excluded.updated_at
    `);
    const now = utcNow();
    let count = 0;
    for (const record of records) {
      const driverNumber = intOrNull(record.driver_number);
      const date = textOrNull(record.date);
      if (driverNumber === null || date === null) {
        continue;
      }
      statement.run(
        sessionKey,
        driverNumber,
        date,
        intOrNull(record.meeting_key),
        intOrNull(record.position),
        now,
      );
      count += 1;
    }
    return count;
  }

  upsertStints(sessionKey: number, records: JsonRecord[]): number {
    this.upsertCompounds(records.map((record) => normalizeCompound(record.compound)));
    const statement = this.db.prepare(`
      INSERT INTO stint (
          session_key, driver_number, stint_number, meeting_key, lap_start,
          lap_end, compound, tyre_age_at_start, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key, driver_number, stint_number) DO UPDATE SET
          meeting_key = excluded.meeting_key,
          lap_start = excluded.lap_start,
          lap_end = excluded.lap_end,
          compound = excluded.compound,
          tyre_age_at_start = excluded.tyre_age_at_start,
          updated_at = excluded.updated_at
    `);
    const now = utcNow();
    let count = 0;
    for (const record of records) {
      const driverNumber = intOrNull(record.driver_number);
      const stintNumber = intOrNull(record.stint_number);
      if (driverNumber === null || stintNumber === null) {
        continue;
      }
      statement.run(
        sessionKey,
        driverNumber,
        stintNumber,
        intOrNull(record.meeting_key),
        intOrNull(record.lap_start),
        intOrNull(record.lap_end),
        normalizeCompound(record.compound),
        intOrNull(record.tyre_age_at_start),
        now,
      );
      count += 1;
    }
    return count;
  }

  upsertCompounds(codes: string[]): void {
    const statement = this.db.prepare(`
      INSERT INTO compound (code, display_name, is_wet, sort_order, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
          display_name = excluded.display_name,
          is_wet = excluded.is_wet,
          sort_order = excluded.sort_order,
          updated_at = excluded.updated_at
    `);
    const now = utcNow();
    for (const code of [...new Set(codes)].sort()) {
      const [displayName, isWet, sortOrder] =
        COMPOUNDS[code] ??
        ([titleCase(code), 0, 50] as [string, number, number]);
      statement.run(code, displayName, isWet, sortOrder, now);
    }
  }

  upsertEvents(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO event (
          event_key, session_key, meeting_key, date, driver_number,
          lap_number, category, flag, scope, sector, qualifying_phase,
          message, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(event_key) DO UPDATE SET
          meeting_key = excluded.meeting_key,
          date = excluded.date,
          driver_number = excluded.driver_number,
          lap_number = excluded.lap_number,
          category = excluded.category,
          flag = excluded.flag,
          scope = excluded.scope,
          sector = excluded.sector,
          qualifying_phase = excluded.qualifying_phase,
          message = excluded.message,
          updated_at = excluded.updated_at
    `);
    const now = utcNow();
    let count = 0;
    for (const record of records) {
      statement.run(
        eventKey(sessionKey, record),
        sessionKey,
        intOrNull(record.meeting_key),
        textOrNull(record.date),
        intOrNull(record.driver_number),
        intOrNull(record.lap_number),
        textOrNull(record.category),
        textOrNull(record.flag),
        textOrNull(record.scope),
        intOrNull(record.sector),
        intOrNull(record.qualifying_phase),
        textOrNull(record.message),
        now,
      );
      count += 1;
    }
    return count;
  }

  upsertCarData(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO car_data (
          session_key, driver_number, date, meeting_key, rpm, speed,
          n_gear, throttle, brake, drs, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key, driver_number, date) DO UPDATE SET
          meeting_key = excluded.meeting_key,
          rpm = excluded.rpm,
          speed = excluded.speed,
          n_gear = excluded.n_gear,
          throttle = excluded.throttle,
          brake = excluded.brake,
          drs = excluded.drs,
          updated_at = excluded.updated_at
    `);
    const now = utcNow();
    let count = 0;
    for (const record of records) {
      const driverNumber = intOrNull(record.driver_number);
      const date = textOrNull(record.date);
      if (driverNumber === null || date === null) {
        continue;
      }
      statement.run(
        sessionKey,
        driverNumber,
        date,
        intOrNull(record.meeting_key),
        intOrNull(record.rpm),
        intOrNull(record.speed),
        intOrNull(record.n_gear),
        intOrNull(record.throttle),
        intOrNull(record.brake),
        intOrNull(record.drs),
        now,
      );
      count += 1;
    }
    return count;
  }

  upsertTrackSamples(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO track_sample (
          session_key, driver_number, date, lap_number, progress
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(session_key, driver_number, date) DO UPDATE SET
          lap_number = excluded.lap_number,
          progress = excluded.progress
    `);
    let count = 0;
    for (const record of records) {
      const driverNumber = intOrNull(record.driver_number);
      const date = textOrNull(record.date);
      if (driverNumber === null || date === null) {
        continue;
      }
      statement.run(
        sessionKey,
        driverNumber,
        date,
        intOrNull(record.lap_number),
        floatOrNull(record.progress ?? record.p),
      );
      count += 1;
    }
    return count;
  }

  upsertIntervals(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO interval (
          session_key, driver_number, date, gap_to_leader, interval
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(session_key, driver_number, date) DO UPDATE SET
          gap_to_leader = excluded.gap_to_leader,
          interval = excluded.interval
    `);
    let count = 0;
    for (const record of records) {
      const driverNumber = intOrNull(record.driver_number);
      const date = textOrNull(record.date);
      if (driverNumber === null || date === null) {
        continue;
      }
      statement.run(
        sessionKey,
        driverNumber,
        date,
        floatOrNull(record.gap_to_leader),
        floatOrNull(record.interval),
      );
      count += 1;
    }
    return count;
  }

  upsertWeather(sessionKey: number, records: JsonRecord[]): number {
    const statement = this.db.prepare(`
      INSERT INTO weather (
          session_key, date, air_temp, track_temp, rainfall, humidity,
          wind_speed, wind_direction
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key, date) DO UPDATE SET
          air_temp = excluded.air_temp,
          track_temp = excluded.track_temp,
          rainfall = excluded.rainfall,
          humidity = excluded.humidity,
          wind_speed = excluded.wind_speed,
          wind_direction = excluded.wind_direction
    `);
    let count = 0;
    for (const record of records) {
      const date = textOrNull(record.date);
      if (date === null) {
        continue;
      }
      statement.run(
        sessionKey,
        date,
        floatOrNull(record.air_temp),
        floatOrNull(record.track_temp),
        intOrNull(record.rainfall),
        floatOrNull(record.humidity),
        floatOrNull(record.wind_speed),
        floatOrNull(record.wind_direction),
      );
      count += 1;
    }
    return count;
  }

  upsertTrack(sessionKey: number, record: JsonRecord): number {
    const statement = this.db.prepare(`
      INSERT INTO track (session_key, path_json, view_box, source)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(session_key) DO UPDATE SET
          path_json = excluded.path_json,
          view_box = excluded.view_box,
          source = excluded.source
    `);
    const pathJson =
      record.path_json !== undefined
        ? textOrNull(record.path_json)
        : jsonArray(record.path);
    statement.run(
      sessionKey,
      pathJson,
      textOrNull(record.view_box ?? record.viewBox),
      textOrNull(record.source),
    );
    return 1;
  }

  lastPositionDate(sessionKey: number): string | null {
    return this.maxValue("position", "date", sessionKey);
  }

  lastEventDate(sessionKey: number): string | null {
    return this.maxValue("event", "date", sessionKey);
  }

  lastCarDate(sessionKey: number, driverNumber: number): string | null {
    const row = this.db
      .prepare(
        `
        SELECT MAX(date) AS value
        FROM car_data
        WHERE session_key = ? AND driver_number = ?
        `,
      )
      .get(sessionKey, driverNumber) as { value: string | null } | undefined;
    return row?.value ?? null;
  }

  private maxValue(
    table: "position" | "event",
    column: "date",
    sessionKey: number,
  ): string | null {
    const row = this.db
      .prepare(
        `SELECT MAX("${column}") AS value FROM "${table}" WHERE session_key = ?`,
      )
      .get(sessionKey) as { value: string | null } | undefined;
    return row?.value ?? null;
  }
}

export function normalizeCompound(value: unknown): string {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "unknown";
  }
  return String(value).trim().toLowerCase();
}

function eventKey(sessionKey: number, record: JsonRecord): string {
  const payload = [
    sessionKey,
    textOrNull(record.date),
    intOrNull(record.driver_number),
    intOrNull(record.lap_number),
    textOrNull(record.category),
    textOrNull(record.flag),
    textOrNull(record.scope),
    intOrNull(record.sector),
    intOrNull(record.qualifying_phase),
    textOrNull(record.message),
  ];
  return createHash("sha1").update(JSON.stringify(payload)).digest("hex");
}

function requiredInt(record: JsonRecord, key: string): number {
  const value = intOrNull(record[key]);
  if (value === null) {
    throw new Error(`record is missing required integer field ${key}`);
  }
  return value;
}

function intOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function floatOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function textOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function boolToInt(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (typeof value === "string") {
    return ["1", "true", "yes"].includes(value.trim().toLowerCase()) ? 1 : 0;
  }
  return value ? 1 : 0;
}

function jsonArray(value: unknown): string | null {
  return value === null || value === undefined ? null : JSON.stringify(value);
}

function titleCase(value: string): string {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
