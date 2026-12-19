import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { OpenF1Capture } from "./openf1.ts";
import { buildPackFromRaw } from "./pack.ts";
import {
  validatePack,
  type ValidationIssue,
  type ValidationResult,
} from "./validate.ts";

const DEFAULT_CACHE_DIR = "tools/capture/.cache";
const DEFAULT_OUT_DIR = "ingester/replay/packs";
const USAGE = `Usage:
  npm run capture:session -- --session <key> [--cache-dir <dir>] [--refresh]
  npm run packs:build -- --session <key> --race <name> [--out-dir <dir>] [--cache-dir <dir>] [--refresh]
  npm run packs:build -- --session <key> --race <name> --raw-dir <dir> [--source fastf1]
  npm run packs:validate -- [--dir <dir>] [--file <pack.json> ...] [pack.json ...]
  npm run test:capture

Options:
  --session <key>          OpenF1 session key to capture and build.
  --race <name>            Stable pack name (lowercase letters, digits, underscores).
  --cache-dir <dir>        Resumable raw capture cache (default ${DEFAULT_CACHE_DIR}).
  --raw-dir <dir>          Build from an existing raw directory without capturing.
  --out-dir <dir>          Pack output directory (default ${DEFAULT_OUT_DIR}).
  --dir <dir>              Directory of packs to validate (default ${DEFAULT_OUT_DIR}).
  --file <pack.json>       Validate one pack; repeat for more files.
  --source <name>          Provenance source: openf1 or fastf1 (default openf1).
  --progress-interval <ms> Progress sample interval (default 10000).
  --refresh                Ignore cached raw responses and capture them again.
  --help                   Show this help.
`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    options: {
      session: { type: "string" },
      race: { type: "string" },
      "cache-dir": { type: "string" },
      "raw-dir": { type: "string" },
      "out-dir": { type: "string" },
      dir: { type: "string" },
      file: { type: "string", multiple: true },
      source: { type: "string" },
      "progress-interval": { type: "string" },
      refresh: { type: "boolean" },
      help: { type: "boolean" },
    },
    allowPositionals: true,
    strict: true,
  });

  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }

  const command = positionals[0];
  if (!command) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
    return;
  }

  if (command === "capture") {
    await runCapture(values);
    return;
  }
  if (command === "build") {
    await runBuild(values);
    return;
  }
  if (command === "validate") {
    await runValidate(values, positionals.slice(1));
    return;
  }

  process.stderr.write(`Unknown command: ${command}\n\n${USAGE}`);
  process.exitCode = 2;
}

async function runCapture(values: CommandValues): Promise<void> {
  const sessionKey = requiredSessionKey(values.session);
  const cacheDir = resolve(values["cache-dir"] ?? DEFAULT_CACHE_DIR);
  const capture = new OpenF1Capture({
    cacheDir,
    refresh: values.refresh === true,
    onProgress: (message) => process.stdout.write(`${message}\n`),
  });
  const result = await capture.captureSession(sessionKey);
  process.stdout.write(
    `captured session ${result.sessionKey} into ${result.rawDir} ` +
      `(${result.requested} requested, ${result.cached} cached)\n`,
  );
}

async function runBuild(values: CommandValues): Promise<void> {
  const sessionKey = requiredSessionKey(values.session);
  const race = requiredRace(values.race);
  const cacheDir = resolve(values["cache-dir"] ?? DEFAULT_CACHE_DIR);
  const outDir = resolve(values["out-dir"] ?? DEFAULT_OUT_DIR);
  const rawDir = values["raw-dir"];
  const source = values.source;
  if (source !== undefined && source !== "openf1" && source !== "fastf1") {
    throw new Error("--source must be openf1 or fastf1");
  }
  if (rawDir === undefined && values.source === "fastf1") {
    throw new Error("--source fastf1 requires --raw-dir");
  }
  const progressIntervalMs = parsePositiveInteger(
    values["progress-interval"] ?? "10000",
    "--progress-interval",
  );

  let rawDirectory: string;
  if (rawDir !== undefined) {
    rawDirectory = resolve(rawDir);
  } else {
    const capture = new OpenF1Capture({
      cacheDir,
      refresh: values.refresh === true,
      onProgress: (message) => process.stdout.write(`${message}\n`),
    });
    const captured = await capture.captureSession(sessionKey);
    rawDirectory = captured.rawDir;
  }
  const result = await buildPackFromRaw({
    race,
    rawDir: rawDirectory,
    source,
    progressIntervalMs,
  });
  const validation = validatePack(result.pack);
  printValidation(`built ${race}`, validation);
  if (validation.errors.length > 0) {
    process.exitCode = 1;
    return;
  }
  const outputPath = join(outDir, `${race}.json`);
  await writePack(outputPath, result.pack);
  const sha256 = String(
    (result.pack.provenance as Record<string, unknown>).sha256,
  );
  const { summary } = result;
  process.stdout.write(
    `wrote ${outputPath}\n` +
      `  session ${summary.sessionKey}, ${summary.drivers} drivers, ` +
      `${summary.laps} laps, ${summary.positions} positions, ` +
      `${summary.intervals} intervals, ${summary.weather} weather rows, ` +
      `${summary.raceControl} race-control rows\n` +
      `  track ${summary.trackPoints} points from driver ${summary.sourceLap.driver_number} ` +
      `lap ${summary.sourceLap.lap_number} (${summary.sourceLap.lap_duration.toFixed(3)}s), ` +
      `${summary.progress} progress samples\n` +
      `  sha256 ${sha256}\n`,
  );
}

async function runValidate(
  values: CommandValues,
  positionalPaths: string[],
): Promise<void> {
  const explicit = [...(values.file ?? []), ...positionalPaths].map((path) =>
    resolve(path),
  );
  const files =
    explicit.length > 0
      ? explicit
      : await collectJsonFiles(resolve(values.dir ?? DEFAULT_OUT_DIR));
  if (files.length === 0) {
    process.stderr.write("No pack files found to validate\n");
    process.exitCode = 1;
    return;
  }

  let failed = false;
  for (const file of files) {
    let payload: unknown;
    try {
      payload = JSON.parse(await readFile(file, "utf8"));
    } catch (error) {
      failed = true;
      process.stderr.write(
        `${file}: cannot read JSON: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      continue;
    }
    const validation = validatePack(payload);
    printValidation(file, validation);
    if (validation.errors.length > 0) {
      failed = true;
    }
  }
  if (failed) {
    process.exitCode = 1;
  }
}

type CommandValues = {
  session?: string;
  race?: string;
  "cache-dir"?: string;
  "raw-dir"?: string;
  "out-dir"?: string;
  dir?: string;
  file?: string[];
  source?: string;
  "progress-interval"?: string;
  refresh?: boolean;
  help?: boolean;
};

async function collectJsonFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectJsonFiles(path)));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      files.push(path);
    }
  }
  return files.sort();
}

function printValidation(label: string, validation: ValidationResult): void {
  const issues = validation.errors.length + validation.warnings.length;
  if (issues === 0) {
    process.stdout.write(`${label}: ok\n`);
    return;
  }
  for (const warning of validation.warnings) {
    process.stdout.write(`${label}: warning ${formatIssue(warning)}\n`);
  }
  for (const error of validation.errors) {
    process.stderr.write(`${label}: error ${formatIssue(error)}\n`);
  }
  if (validation.errors.length === 0) {
    process.stdout.write(
      `${label}: ok with ${validation.warnings.length} warning(s)\n`,
    );
  }
}

function formatIssue(issue: ValidationIssue): string {
  return `[${issue.rule}] ${issue.path}: ${issue.message}`;
}

function requiredSessionKey(value: string | undefined): number {
  if (!value) {
    throw new Error("--session is required");
  }
  const sessionKey = parsePositiveInteger(value, "--session");
  return sessionKey;
}

function requiredRace(value: string | undefined): string {
  if (!value) {
    throw new Error("--race is required");
  }
  if (!/^[a-z0-9_]+$/.test(value)) {
    throw new Error(
      "--race must contain only lowercase letters, numbers, and underscores",
    );
  }
  return value;
}

function parsePositiveInteger(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
  return parsed;
}

async function writePack(path: string, pack: Record<string, unknown>): Promise<void> {
  const { mkdir, rename, writeFile } = await import("node:fs/promises");
  const { dirname } = await import("node:path");
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  await writeFile(temporary, `${JSON.stringify(pack, null, 2)}\n`, "utf8");
  await rename(temporary, path);
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
