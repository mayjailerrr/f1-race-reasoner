import { parseArgs } from "node:util";

import { ConfigError, loadConfig, validateConfig } from "./config";
import { initDb } from "./db";
import { JolpicaClient } from "./jolpica/client";
import { JolpicaIngester } from "./jolpica/ingester";
import { OpenF1Client } from "./openf1/client";
import { OpenF1FixtureClient } from "./openf1/fixture_client";
import { OpenF1Ingester } from "./openf1/ingester";
import { runReplaySessionFromEnv } from "./replay_session";
import { Store } from "./store";
import type { Config, Logger, Source } from "./types";

const COMMANDS = new Set(["poll", "replay", "replay-session", "init-db"]);
const LOG_LEVELS: Record<string, number> = {
  DEBUG: 10,
  INFO: 20,
  WARNING: 30,
  ERROR: 40,
  CRITICAL: 50,
};

export async function main(
  argv: string[] = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
): Promise<number> {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        source: { type: "string" },
        fixtures: { type: "string" },
        db: { type: "string" },
        "session-key": { type: "string" },
        year: { type: "string" },
        once: { type: "boolean" },
        "max-polls": { type: "string" },
        race: { type: "string" },
        speed: { type: "string" },
        fixture: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    console.error(errorMessage(error));
    return 2;
  }

  if (parsed.values.help) {
    printUsage();
    return 0;
  }

  const command = parsed.positionals[0];
  if (!command || !COMMANDS.has(command)) {
    printUsage();
    return 2;
  }

  if (command === "replay-session") {
    return runReplaySessionCommand(parsed.values, env);
  }

  let config: Config;
  try {
    config = configFor(command, parsed.values, env);
  } catch (error) {
    console.error(`configuration error: ${errorMessage(error)}`);
    return 2;
  }

  if (command === "init-db") {
    const db = initDb(config.dbPath);
    db.close();
    console.log(`initialized ${config.dbPath}`);
    return 0;
  }

  return run(config);
}

function configFor(
  command: string,
  values: Record<string, unknown>,
  env: Record<string, string | undefined>,
): Config {
  const config = loadConfig(env);
  const overrides: Partial<Config> = {};

  if (typeof values.source === "string") {
    overrides.source = values.source as Source;
  }
  if (typeof values.fixtures === "string") {
    overrides.fixtureDir = values.fixtures;
  }
  if (typeof values.db === "string") {
    overrides.dbPath = values.db;
  }
  if (typeof values["session-key"] === "string") {
    overrides.openF1SessionKey = parseIntOption(
      values["session-key"],
      "--session-key",
    );
  }
  if (typeof values.year === "string") {
    overrides.year = parseIntOption(values.year, "--year");
  }
  if (values.once === true) {
    overrides.once = true;
  }
  if (typeof values["max-polls"] === "string") {
    overrides.maxPolls = parseIntOption(values["max-polls"], "--max-polls");
  }
  if (command === "replay") {
    overrides.source = "fixture";
    overrides.once = true;
  }

  const merged = { ...config, ...overrides };
  validateConfig(merged);
  return merged;
}


async function runReplaySessionCommand(
  values: Record<string, unknown>,
  env: Record<string, string | undefined>,
): Promise<number> {
  const replayEnv = { ...env };
  if (typeof values.race === "string") {
    replayEnv.REPLAY_RACE = values.race;
  }
  if (typeof values.speed === "string") {
    replayEnv.REPLAY_SPEED = values.speed;
  }
  if (typeof values.fixture === "string") {
    replayEnv.REPLAY_FIXTURE = values.fixture;
  }
  if (typeof values.fixtures === "string") {
    replayEnv.REPLAY_FIXTURE_DIR = values.fixtures;
  }
  if (typeof values.db === "string") {
    replayEnv.INGESTER_DB_PATH = values.db;
  }

  const logger = buildLogger((env.INGESTER_LOG_LEVEL ?? "INFO").trim().toUpperCase());
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    await runReplaySessionFromEnv(replayEnv, logger, controller.signal);
    return 0;
  } catch (error) {
    logger.error(`replay stopped: ${errorMessage(error)}`);
    return 1;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

async function run(config: Config): Promise<number> {
  const logger = buildLogger(config.logLevel);
  if (config.source === "jolpica") {
    return runJolpica(config, logger);
  }

  const controller = new AbortController();
  const stop = () => controller.abort();
  let store: Store | null = null;

  if (!config.once) {
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  }

  try {
    store = new Store(initDb(config.dbPath), config.source);
    const client =
      config.source === "fixture"
        ? new OpenF1FixtureClient(config.fixtureDir)
        : new OpenF1Client({ baseUrl: config.openF1BaseUrl });
    const ingester = new OpenF1Ingester(client, store, config, logger);
    await ingester.runForever(controller.signal);
    return 0;
  } catch (error) {
    logger.error(`ingester stopped: ${errorMessage(error)}`);
    return 1;
  } finally {
    if (!config.once) {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
    }
    store?.close();
  }
}

async function runJolpica(config: Config, logger: Logger): Promise<number> {
  let store: Store | null = null;
  try {
    store = new Store(initDb(config.dbPath), config.source);
    const client = new JolpicaClient({ baseUrl: config.jolpicaBaseUrl });
    const ingester = new JolpicaIngester(client, store, config, logger);
    const stats = await ingester.runOnce();
    logger.info(
      `jolpica complete: year=${stats.year} races=${stats.races} ` +
        `drivers=${stats.drivers} laps=${stats.laps} ` +
        `positions=${stats.positions} stints=${stats.stints} ` +
        `events=${stats.events}`,
    );
    return 0;
  } catch (error) {
    logger.error(`ingester stopped: ${errorMessage(error)}`);
    return 1;
  } finally {
    store?.close();
  }
}

function buildLogger(level: string): Logger {
  const threshold = LOG_LEVELS[level] ?? LOG_LEVELS.INFO ?? 20;
  return {
    info(message: string): void {
      if (threshold <= (LOG_LEVELS.INFO ?? 20)) {
        console.info(`${timestamp()} INFO ingester ${message}`);
      }
    },
    error(message: string): void {
      if (threshold <= (LOG_LEVELS.ERROR ?? 40)) {
        console.error(`${timestamp()} ERROR ingester ${message}`);
      }
    },
  };
}

function parseIntOption(raw: string, name: string): number {
  if (raw.trim() === "") {
    throw new ConfigError(`${name} must be an integer`);
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new ConfigError(`${name} must be an integer, got ${raw}`);
  }
  return value;
}

function printUsage(): void {
  console.log(`Usage: node dist/cli.js <command> [options]

Commands:
  poll             Ingest the configured source (Jolpica runs one 3-race snapshot)
  replay           Ingest fixture files once
  replay-session   Replay one fixture over time at REPLAY_SPEED
  init-db          Create the SQLite schema

Options:
  --source <jolpica|live|fixture>  Override INGESTER_SOURCE
  --fixtures <dir>         Override INGESTER_FIXTURE_DIR
  --db <path>              Override INGESTER_DB_PATH
  --session-key <number>   Pin an OpenF1 session
  --year <number>          Select a Jolpica season or OpenF1 season
  --once                   Exit after one successful poll
  --max-polls <number>     Stop after this many attempts
  --race <name>            Replay fixture name (replay-session)
  --speed <number>         Replay speed multiplier (replay-session)
  --fixture <path>         Replay fixture JSON path (replay-session)
  -h, --help               Show this help`);
}

function timestamp(): string {
  return new Date().toISOString();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

if (require.main === module) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(errorMessage(error));
      process.exitCode = 1;
    });
}
