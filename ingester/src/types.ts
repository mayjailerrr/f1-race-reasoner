export type Source = "jolpica" | "live" | "fixture";

export type JsonRecord = Record<string, unknown>;

export interface Config {
  source: Source;
  openF1BaseUrl: string;
  jolpicaBaseUrl: string;
  openF1SessionKey: number | null;
  year: number | null;
  pollIntervalSeconds: number;
  backoffInitialSeconds: number;
  backoffMaxSeconds: number;
  dbPath: string;
  fixtureDir: string;
  openF1CarDataEnabled: boolean;
  once: boolean;
  maxPolls: number | null;
  logLevel: string;
}

export interface Logger {
  info(message: string): void;
  error(message: string): void;
}
