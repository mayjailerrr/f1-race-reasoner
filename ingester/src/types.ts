export type Source = "jolpica" | "live" | "fixture";

export type JsonRecord = Record<string, unknown>;

export interface Config {
  source: Source;
  baseUrl: string;
  jolpicaBaseUrl: string;
  sessionKey: number | null;
  year: number | null;
  pollIntervalSeconds: number;
  backoffInitialSeconds: number;
  backoffMaxSeconds: number;
  dbPath: string;
  fixtureDir: string;
  carDataEnabled: boolean;
  once: boolean;
  maxPolls: number | null;
  logLevel: string;
}

export interface Client {
  sessions(
    sessionKey?: number | "latest" | null,
    year?: number | null,
    filters?: Record<string, unknown>,
  ): Promise<JsonRecord[]>;
  latestSession(): Promise<JsonRecord>;
  drivers(sessionKey: number): Promise<JsonRecord[]>;
  laps(sessionKey: number): Promise<JsonRecord[]>;
  positions(sessionKey: number, since?: string | null): Promise<JsonRecord[]>;
  carData(
    sessionKey: number,
    driverNumber: number,
    since?: string | null,
  ): Promise<JsonRecord[]>;
  stints(sessionKey: number): Promise<JsonRecord[]>;
  raceControl(sessionKey: number, since?: string | null): Promise<JsonRecord[]>;
}

export interface Logger {
  info(message: string): void;
  error(message: string): void;
}

export interface RunStats {
  sessionKey: number;
  drivers: number;
  laps: number;
  positions: number;
  stints: number;
  events: number;
  carData: number;
}
