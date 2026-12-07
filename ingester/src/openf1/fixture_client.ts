import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { statSync } from "node:fs";

import type { JsonRecord } from "../types";
import type { OpenF1Api } from "./types";

export class OpenF1FixtureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenF1FixtureError";
  }
}

export class OpenF1FixtureClient implements OpenF1Api {
  readonly fixtureDir: string;

  constructor(fixtureDir: string) {
    this.fixtureDir = fixtureDir;
    if (!statSync(fixtureDir, { throwIfNoEntry: false })?.isDirectory()) {
      throw new OpenF1FixtureError(
        `Fixture directory does not exist: ${fixtureDir}`,
      );
    }
  }

  async sessions(
    sessionKey: number | "latest" | null = null,
    year: number | null = null,
    filters: Record<string, unknown> = {},
  ): Promise<JsonRecord[]> {
    let records = await this.read("sessions.json");
    if (sessionKey === "latest") {
      return records.length > 0 ? [latest(records)] : [];
    }
    records = filterEqual(records, "session_key", sessionKey);
    records = filterEqual(records, "year", year);
    for (const [key, value] of Object.entries(filters)) {
      records = filterEqual(records, key, value);
    }
    return records;
  }

  async latestSession(): Promise<JsonRecord> {
    const records = await this.read("sessions.json");
    if (records.length === 0) {
      throw new OpenF1FixtureError("Fixture sessions.json is empty");
    }
    return latest(records);
  }

  async drivers(sessionKey: number): Promise<JsonRecord[]> {
    return filterEqual(await this.read("drivers.json"), "session_key", sessionKey);
  }

  async laps(sessionKey: number): Promise<JsonRecord[]> {
    return filterEqual(await this.read("laps.json"), "session_key", sessionKey);
  }

  async positions(
    sessionKey: number,
    since: string | null = null,
  ): Promise<JsonRecord[]> {
    const records = filterEqual(
      await this.read("positions.json"),
      "session_key",
      sessionKey,
    );
    return filterSince(records, "date", since);
  }

  async carData(
    sessionKey: number,
    driverNumber: number,
    since: string | null = null,
  ): Promise<JsonRecord[]> {
    let records = filterEqual(
      await this.read("car_data.json"),
      "session_key",
      sessionKey,
    );
    records = filterEqual(records, "driver_number", driverNumber);
    return filterSince(records, "date", since);
  }

  async stints(sessionKey: number): Promise<JsonRecord[]> {
    return filterEqual(await this.read("stints.json"), "session_key", sessionKey);
  }

  async raceControl(
    sessionKey: number,
    since: string | null = null,
  ): Promise<JsonRecord[]> {
    const records = filterEqual(
      await this.read("race_control.json"),
      "session_key",
      sessionKey,
    );
    return filterSince(records, "date", since);
  }

  private async read(name: string): Promise<JsonRecord[]> {
    const path = join(this.fixtureDir, name);
    let payload: unknown;
    try {
      payload = JSON.parse(await readFile(path, "utf8"));
    } catch (error) {
      if (isMissingFile(error)) {
        return [];
      }
      throw error;
    }
    if (!Array.isArray(payload)) {
      throw new OpenF1FixtureError(`Fixture ${path} must contain a JSON list`);
    }
    return payload.filter(isRecord);
  }
}

function filterEqual(
  records: JsonRecord[],
  key: string,
  value: unknown,
): JsonRecord[] {
  if (value === null || value === undefined) {
    return records;
  }
  return records.filter((record) => record[key] === value);
}

function filterSince(
  records: JsonRecord[],
  key: string,
  since: string | null,
): JsonRecord[] {
  if (since === null) {
    return records;
  }
  return records.filter((record) => {
    const value = record[key];
    return value !== null && value !== undefined && String(value) > since;
  });
}

function latest(records: JsonRecord[]): JsonRecord {
  return records.reduce((current, record) => {
    const currentDate = String(current.date_start ?? "");
    const recordDate = String(record.date_start ?? "");
    if (recordDate > currentDate) {
      return record;
    }
    if (recordDate === currentDate) {
      return Number(record.session_key ?? 0) > Number(current.session_key ?? 0)
        ? record
        : current;
    }
    return current;
  });
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMissingFile(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}
