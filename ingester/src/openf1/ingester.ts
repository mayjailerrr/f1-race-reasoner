import type { Config, JsonRecord, Logger } from "../types";
import type { Store } from "../store";
import type { OpenF1Api, OpenF1RunStats } from "./types";

export class OpenF1IngesterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenF1IngesterError";
  }
}

export class OpenF1Ingester {
  private readonly client: OpenF1Api;
  private readonly store: Store;
  private readonly config: Config;
  private readonly logger: Logger;
  private sessionKey: number | null = null;

  constructor(client: OpenF1Api, store: Store, config: Config, logger: Logger) {
    this.client = client;
    this.store = store;
    this.config = config;
    this.logger = logger;
  }

  async prepare(): Promise<number> {
    if (this.sessionKey !== null) {
      return this.sessionKey;
    }

    const session = await this.resolveSession();
    const sessionKey = requiredInt(session, "session_key");
    this.store.upsertSession(session);
    this.sessionKey = sessionKey;
    this.logger.info(
      `selected session ${sessionKey} (${String(session.year ?? "")} ${String(
        session.session_name ?? "",
      )})`.trim(),
    );
    return sessionKey;
  }

  async runOnce(): Promise<OpenF1RunStats> {
    const sessionKey = await this.prepare();
    this.store.begin();
    try {
      const drivers = await this.client.drivers(sessionKey);
      const driverCount = this.store.upsertDrivers(sessionKey, drivers);

      const laps = await this.client.laps(sessionKey);
      const lapCount = this.store.upsertLaps(sessionKey, laps);

      const positions = await this.client.positions(sessionKey);
      const positionCount = this.store.upsertPositions(sessionKey, positions);

      const stints = await this.client.stints(sessionKey);
      const stintCount = this.store.upsertStints(sessionKey, stints);

      const events = await this.client.raceControl(sessionKey);
      const eventCount = this.store.upsertEvents(sessionKey, events);

      let carDataCount = 0;
      if (this.config.openF1CarDataEnabled) {
        for (const driver of drivers) {
          const driverNumber = intOrNull(driver.driver_number);
          if (driverNumber === null) {
            continue;
          }
          const since = this.store.lastCarDate(sessionKey, driverNumber);
          const samples = await this.client.carData(
            sessionKey,
            driverNumber,
            since,
          );
          carDataCount += this.store.upsertCarData(sessionKey, samples);
        }
      }

      this.store.commit();
      return {
        sessionKey,
        drivers: driverCount,
        laps: lapCount,
        positions: positionCount,
        stints: stintCount,
        events: eventCount,
        carData: carDataCount,
      };
    } catch (error) {
      this.store.rollback();
      throw error;
    }
  }

  async runForever(signal: AbortSignal): Promise<void> {
    let attempts = 0;
    let backoff = this.config.backoffInitialSeconds;

    while (!signal.aborted) {
      try {
        const stats = await this.runOnce();
        attempts += 1;
        backoff = this.config.backoffInitialSeconds;
        this.logger.info(`poll complete: ${summary(stats)}`);

        if (this.config.once || limitReached(attempts, this.config.maxPolls)) {
          break;
        }
        if (await sleep(this.config.pollIntervalSeconds * 1000, signal)) {
          break;
        }
      } catch (error) {
        attempts += 1;
        if (this.config.once || limitReached(attempts, this.config.maxPolls)) {
          throw error;
        }
        this.logger.error(`poll failed: ${errorMessage(error)}`);
        if (await sleep(backoff * 1000, signal)) {
          break;
        }
        backoff = Math.min(backoff * 2, this.config.backoffMaxSeconds);
      }
    }
  }

  private async resolveSession(): Promise<JsonRecord> {
    if (this.config.openF1SessionKey !== null) {
      const sessions = await this.client.sessions(this.config.openF1SessionKey);
      const session = sessions[0];
      if (!session) {
        throw new OpenF1IngesterError(
          `OpenF1 has no session with session_key=${this.config.openF1SessionKey}`,
        );
      }
      return session;
    }

    if (this.config.year !== null) {
      const sessions = await this.client.sessions(null, this.config.year);
      if (sessions.length === 0) {
        throw new OpenF1IngesterError(
          `OpenF1 has no sessions for year=${this.config.year}`,
        );
      }
      for (const record of sessions) {
        this.store.upsertSession(record);
      }
      return latest(sessions);
    }

    return this.client.latestSession();
  }
}

function summary(stats: OpenF1RunStats): string {
  return (
    `session=${stats.sessionKey} drivers=${stats.drivers} laps=${stats.laps} ` +
    `positions=${stats.positions} stints=${stats.stints} events=${stats.events} ` +
    `car_data=${stats.carData}`
  );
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

function limitReached(attempts: number, maxPolls: number | null): boolean {
  return maxPolls !== null && attempts >= maxPolls;
}

function requiredInt(record: JsonRecord, key: string): number {
  const value = intOrNull(record[key]);
  if (value === null) {
    throw new OpenF1IngesterError(
      `session record is missing required integer field ${key}`,
    );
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

function sleep(milliseconds: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(true);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timer);
      resolve(true);
    };
    timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(false);
    }, milliseconds);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
