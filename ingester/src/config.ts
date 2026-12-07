import type { Config, Source } from "./types";

export const DEFAULT_OPENF1_BASE_URL = "https://api.openf1.org/v1";
export const DEFAULT_JOLPICA_BASE_URL = "https://api.jolpi.ca";

const VALID_SOURCES: Source[] = ["jolpica", "live", "fixture"];
const VALID_LOG_LEVELS = new Set([
  "CRITICAL",
  "ERROR",
  "WARNING",
  "INFO",
  "DEBUG",
]);

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export function loadConfig(
  env: Record<string, string | undefined> = process.env,
): Config {
  const source = (env.INGESTER_SOURCE ?? "jolpica")
    .trim()
    .toLowerCase() as Source;
  const config: Config = {
    source,
    openF1BaseUrl: (env.OPENF1_BASE_URL ?? DEFAULT_OPENF1_BASE_URL).trim(),
    jolpicaBaseUrl: (env.JOLPICA_BASE_URL ?? DEFAULT_JOLPICA_BASE_URL).trim(),
    openF1SessionKey: optionalInt(
      env.OPENF1_SESSION_KEY,
      "OPENF1_SESSION_KEY",
    ),
    year:
      optionalInt(env.JOLPICA_YEAR, "JOLPICA_YEAR") ??
      optionalInt(env.OPENF1_YEAR, "OPENF1_YEAR"),
    pollIntervalSeconds: numberValue(
      env.POLL_INTERVAL_SECONDS,
      5,
      "POLL_INTERVAL_SECONDS",
    ),
    backoffInitialSeconds: numberValue(
      env.INGESTER_BACKOFF_INITIAL_SECONDS,
      2,
      "INGESTER_BACKOFF_INITIAL_SECONDS",
    ),
    backoffMaxSeconds: numberValue(
      env.INGESTER_BACKOFF_MAX_SECONDS,
      60,
      "INGESTER_BACKOFF_MAX_SECONDS",
    ),
    dbPath: (env.INGESTER_DB_PATH ?? "cache.db").trim(),
    fixtureDir: (env.INGESTER_FIXTURE_DIR ?? "fixtures").trim(),
    openF1CarDataEnabled: boolValue(
      env.INGESTER_CAR_DATA_ENABLED,
      true,
      "INGESTER_CAR_DATA_ENABLED",
    ),
    once: boolValue(env.INGESTER_ONCE, false, "INGESTER_ONCE"),
    maxPolls: optionalInt(env.INGESTER_MAX_POLLS, "INGESTER_MAX_POLLS"),
    logLevel: (env.INGESTER_LOG_LEVEL ?? "INFO").trim().toUpperCase(),
  };

  validateConfig(config);
  return config;
}

export function validateConfig(config: Config): void {
  if (!VALID_SOURCES.includes(config.source)) {
    throw new ConfigError(
      `INGESTER_SOURCE must be one of ${VALID_SOURCES.join(", ")}`,
    );
  }
  if (!config.openF1BaseUrl) {
    throw new ConfigError("OPENF1_BASE_URL must not be empty");
  }
  if (!config.jolpicaBaseUrl) {
    throw new ConfigError("JOLPICA_BASE_URL must not be empty");
  }
  if (!Number.isFinite(config.pollIntervalSeconds) || config.pollIntervalSeconds <= 0) {
    throw new ConfigError("POLL_INTERVAL_SECONDS must be greater than zero");
  }
  if (
    !Number.isFinite(config.backoffInitialSeconds) ||
    config.backoffInitialSeconds <= 0
  ) {
    throw new ConfigError(
      "INGESTER_BACKOFF_INITIAL_SECONDS must be greater than zero",
    );
  }
  if (config.backoffMaxSeconds < config.backoffInitialSeconds) {
    throw new ConfigError(
      "INGESTER_BACKOFF_MAX_SECONDS must be greater than or equal to the initial backoff",
    );
  }
  if (config.maxPolls !== null && config.maxPolls < 1) {
    throw new ConfigError("INGESTER_MAX_POLLS must be at least 1");
  }
  if (!VALID_LOG_LEVELS.has(config.logLevel)) {
    throw new ConfigError(
      "INGESTER_LOG_LEVEL must be a standard log level",
    );
  }
}

function optionalInt(raw: string | undefined, name: string): number | null {
  if (raw === undefined || raw.trim() === "") {
    return null;
  }
  if (raw.trim().toLowerCase() === "latest") {
    return null;
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new ConfigError(`${name} must be an integer, got ${raw}`);
  }
  return value;
}

function numberValue(
  raw: string | undefined,
  fallback: number,
  name: string,
): number {
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new ConfigError(`${name} must be a number, got ${raw}`);
  }
  return value;
}

function boolValue(
  raw: string | undefined,
  fallback: boolean,
  name: string,
): boolean {
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const value = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(value)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(value)) {
    return false;
  }
  throw new ConfigError(`${name} must be a boolean, got ${raw}`);
}
