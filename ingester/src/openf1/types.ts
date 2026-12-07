import type { JsonRecord } from "../types";

export type Transport = (url: string, timeoutMs: number) => Promise<unknown>;

export interface OpenF1Api {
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

export interface OpenF1RunStats {
  sessionKey: number;
  drivers: number;
  laps: number;
  positions: number;
  stints: number;
  events: number;
  carData: number;
}
