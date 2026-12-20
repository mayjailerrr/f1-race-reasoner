import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { initDb } from "./db";
import {
  ensureReplayControl,
  readReplayControl,
  writeReplayControl,
} from "./replay_control";
import { Store } from "./store";
import type { JsonRecord, Logger } from "./types";

export const REPLAY_SCHEMA_VERSION = 2;
export const LEGACY_REPLAY_SCHEMA_VERSION = 1;
export const DEFAULT_REPLAY_RACE = "replay_2024_monza";
export const DEFAULT_REPLAY_SPEED = 10;
export const REPLAY_CONTROL_POLL_MS = 100;

export interface ReplayFixture {
  schemaVersion: number;
  race: string;
  provenance?: JsonRecord;
  session: JsonRecord;
  drivers: JsonRecord[];
  stints: JsonRecord[];
  laps: JsonRecord[];
  positions: JsonRecord[];
  raceControl: JsonRecord[];
  weather?: JsonRecord[];
  intervals?: JsonRecord[];
  track?: JsonRecord | null;
  progress?: JsonRecord[];
}

export interface ReplayConfig {
  race: string;
  speed: number;
  fixturePath: string;
  dbPath: string;
  reset: boolean;
}

export interface ReplayStats {
  race: string;
  sessionKey: number;
  frames: number;
  actions: number;
  simulatedMs: number;
  realMs: number;
}

type ReplayAction =
  | { at: number; order: number; sequence: number; kind: "session"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "drivers"; records: JsonRecord[] }
  | { at: number; order: number; sequence: number; kind: "stint"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "lap"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "position"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "track"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "track_sample"; records: JsonRecord[] }
  | { at: number; order: number; sequence: number; kind: "interval"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "weather"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "event"; record: JsonRecord }
  | { at: number; order: number; sequence: number; kind: "session_end"; record: JsonRecord };

export interface ReplayFrame {
  at: number;
  actions: ReplayAction[];
}

export class ReplayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReplayError";
  }
}

export function loadReplayConfig(
  env: Record<string, string | undefined> = process.env,
): ReplayConfig {
  const race = (env.REPLAY_RACE ?? DEFAULT_REPLAY_RACE).trim();
  if (!/^[a-z0-9_]+$/.test(race)) {
    throw new ReplayError("REPLAY_RACE must contain only lowercase letters, numbers, and underscores");
  }
  const speed = numberValue(env.REPLAY_SPEED, DEFAULT_REPLAY_SPEED, "REPLAY_SPEED");
  if (speed <= 0) {
    throw new ReplayError("REPLAY_SPEED must be greater than zero");
  }
  const fixtureDir = (env.REPLAY_FIXTURE_DIR ?? "replay/fixtures").trim();
  const fixturePath = (env.REPLAY_FIXTURE ?? join(fixtureDir, `${race}.json`)).trim();
  const dbPath = (env.INGESTER_DB_PATH ?? "cache.db").trim();
  if (dbPath === "") {
    throw new ReplayError("INGESTER_DB_PATH must not be empty");
  }
  return {
    race,
    speed,
    fixturePath,
    dbPath,
    reset: boolValue(env.REPLAY_RESET, true, "REPLAY_RESET"),
  };
}

export async function readReplayFixture(path: string): Promise<ReplayFixture> {
  let payload: unknown;
  try {
    payload = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new ReplayError(`Replay fixture is not valid JSON: ${path}`);
    }
    throw error;
  }
  return parseReplayFixture(payload, path);
}

export function parseReplayFixture(payload: unknown, source = "replay fixture"): ReplayFixture {
  if (!isRecord(payload)) {
    throw new ReplayError(`${source} must contain a JSON object`);
  }
  const schemaVersion = payload.schemaVersion;
  if (schemaVersion !== LEGACY_REPLAY_SCHEMA_VERSION && schemaVersion !== REPLAY_SCHEMA_VERSION) {
    throw new ReplayError(
      `${source} must use schemaVersion ${LEGACY_REPLAY_SCHEMA_VERSION} or ${REPLAY_SCHEMA_VERSION}`,
    );
  }
  const race = requiredString(payload, "race", source);
  const session = requireRecord(payload, "session", source);
  const sessionKey = requiredInt(session, "session_key", "session");
  const meetingKey = intOrNull(session.meeting_key);
  const provenance = optionalRecord(payload, "provenance", source);
  const drivers = requireArray(payload, "drivers", source).map((record, index) =>
    withSession(record, `drivers[${index}]`, sessionKey, meetingKey),
  );
  const stints = requireArray(payload, "stints", source).map((record, index) =>
    withSession(record, `stints[${index}]`, sessionKey, meetingKey),
  );
  const laps = requireArray(payload, "laps", source).map((record, index) =>
    withSession(record, `laps[${index}]`, sessionKey, meetingKey),
  );
  const positions = requireArray(payload, "positions", source).map((record, index) =>
    withSession(record, `positions[${index}]`, sessionKey, meetingKey),
  );
  const raceControl = requireArray(payload, "race_control", source).map((record, index) =>
    withSession(record, `race_control[${index}]`, sessionKey, meetingKey),
  );
  const weather = optionalArray(payload, "weather", source).map((record, index) =>
    withSession(record, `weather[${index}]`, sessionKey, meetingKey),
  );
  const intervals = optionalArray(payload, "intervals", source).map((record, index) =>
    withSession(record, `intervals[${index}]`, sessionKey, meetingKey),
  );
  const progress = optionalArray(payload, "progress", source).map((record, index) => {
    const child = withSession(record, `progress[${index}]`, sessionKey, meetingKey);
    return {
      ...child,
      progress: child.progress ?? child.p,
    };
  });
  const rawTrack = optionalRecord(payload, "track", source);
  const track =
    rawTrack === null
      ? null
      : withSession(
          {
            ...rawTrack,
            view_box: rawTrack.view_box ?? rawTrack.viewBox,
          },
          "track",
          sessionKey,
          meetingKey,
        );

  return {
    schemaVersion,
    race,
    ...(provenance === null ? {} : { provenance }),
    session,
    drivers,
    stints,
    laps,
    positions,
    raceControl,
    weather,
    intervals,
    track,
    progress,
  };
}

export function buildReplayTimeline(fixture: ReplayFixture): ReplayFrame[] {
  const sessionKey = requiredInt(fixture.session, "session_key", "session");
  const start = timestamp(fixture.session.date_start, "session.date_start");
  const actions: ReplayAction[] = [];
  const lapStarts = new Map<string, number>();

  actions.push({
    at: start,
    order: 0,
    sequence: actions.length,
    kind: "session",
    record: { ...fixture.session, date_end: null },
  });
  if (fixture.drivers.length > 0) {
    actions.push({
      at: start,
      order: 1,
      sequence: actions.length,
      kind: "drivers",
      records: fixture.drivers,
    });
  }
  const track = fixture.track ?? null;
  if (track !== null) {
    actions.push({
      at: start,
      order: 1,
      sequence: actions.length,
      kind: "track",
      record: track,
    });
  }

  for (const lap of fixture.laps) {
    const driver = requiredInt(lap, "driver_number", "lap");
    const lapNumber = requiredInt(lap, "lap_number", "lap");
    const lapStart = timestamp(lap.date_start, `lap ${driver}/${lapNumber}.date_start`);
    lapStarts.set(`${driver}:${lapNumber}`, lapStart);
    const duration = numberOrNull(lap.lap_duration);
    const at = duration === null ? lapStart : lapStart + Math.round(duration * 1000);
    actions.push({
      at,
      order: 4,
      sequence: actions.length,
      kind: "lap",
      record: lap,
    });
  }

  for (const stint of fixture.stints) {
    const driver = requiredInt(stint, "driver_number", "stint");
    const lapStart = requiredInt(stint, "lap_start", "stint");
    const at = lapStarts.get(`${driver}:${lapStart}`);
    if (at === undefined) {
      throw new ReplayError(
        `stint for driver ${driver} starts on lap ${lapStart}, but that lap has no date_start`,
      );
    }
    actions.push({
      at,
      order: 2,
      sequence: actions.length,
      kind: "stint",
      record: stint,
    });
  }

  for (const position of fixture.positions) {
    const at = timestamp(position.date, "position.date");
    actions.push({
      at,
      order: 3,
      sequence: actions.length,
      kind: "position",
      record: position,
    });
  }

  const trackBuckets = new Map<number, JsonRecord[]>();
  for (const sample of fixture.progress ?? []) {
    const at = timestamp(sample.date, "progress.date");
    const bucket = Math.max(0, Math.floor((at - start) / 1000));
    const records = trackBuckets.get(bucket);
    if (records) {
      records.push(sample);
    } else {
      trackBuckets.set(bucket, [sample]);
    }
  }
  const orderedBuckets = [...trackBuckets.entries()].sort(
    (left, right) => left[0] - right[0],
  );
  for (const [bucket, records] of orderedBuckets) {
    actions.push({
      at: start + bucket * 1000,
      order: 3,
      sequence: actions.length,
      kind: "track_sample",
      records,
    });
  }

  for (const interval of fixture.intervals ?? []) {
    const at = timestamp(interval.date, "interval.date");
    actions.push({
      at,
      order: 3,
      sequence: actions.length,
      kind: "interval",
      record: interval,
    });
  }

  for (const sample of fixture.weather ?? []) {
    const at = timestamp(sample.date, "weather.date");
    actions.push({
      at,
      order: 3,
      sequence: actions.length,
      kind: "weather",
      record: sample,
    });
  }

  for (const event of fixture.raceControl) {
    const at = timestamp(event.date, "race_control.date");
    actions.push({
      at,
      order: 5,
      sequence: actions.length,
      kind: "event",
      record: event,
    });
  }

  const end = actions.reduce((latest, action) => Math.max(latest, action.at), start);
  const lastLap = fixture.laps.reduce((latest, lap) => {
    const value = intOrNull(lap.lap_number);
    return value === null ? latest : Math.max(latest, value);
  }, 0);
  const hasFinish = fixture.raceControl.some((event) => isFinishMessage(event.message));
  if (!hasFinish) {
    actions.push({
      at: end,
      order: 5,
      sequence: actions.length,
      kind: "event",
      record: {
        session_key: sessionKey,
        meeting_key: intOrNull(fixture.session.meeting_key),
        date: new Date(end).toISOString(),
        driver_number: null,
        lap_number: lastLap > 0 ? lastLap : null,
        category: "SessionStatus",
        flag: null,
        scope: "Track",
        sector: null,
        qualifying_phase: null,
        message: "SESSION FINISHED",
      },
    });
  }
  actions.push({
    at: end,
    order: 6,
    sequence: actions.length,
    kind: "session_end",
    record: { ...fixture.session, date_end: new Date(end).toISOString() },
  });

  return groupActions(actions);
}

export async function runReplaySession(options: {
  fixture: ReplayFixture;
  dbPath: string;
  speed: number;
  reset?: boolean;
  logger?: Logger;
  signal?: AbortSignal;
  wait?: (milliseconds: number, signal?: AbortSignal) => Promise<boolean>;
}): Promise<ReplayStats> {
  if (!Number.isFinite(options.speed) || options.speed <= 0) {
    throw new ReplayError("Replay speed must be greater than zero");
  }
  const sessionKey = requiredInt(options.fixture.session, "session_key", "session");
  const frames = buildReplayTimeline(options.fixture);
  const db = initDb(options.dbPath);
  const store = new Store(db, "replay");
  const logger = options.logger ?? { info(): void {}, error(): void {} };
  const wait = options.wait ?? sleep;
  const signal = options.signal;
  const started = Date.now();
  const firstFrame = frames[0];
  const firstAt = firstFrame?.at ?? 0;
  const lastFrame = frames[frames.length - 1];
  const lastAt = lastFrame?.at ?? firstAt;
  let previousAt = firstAt;
  let actionCount = 0;

  try {
    if (options.reset !== false) {
      resetReplayCache(store);
      writeReplayControl(db, { state: "playing", speed: options.speed });
    } else {
      ensureReplayControl(db, options.speed);
    }
    for (let index = 0; index < frames.length; index += 1) {
      const frame = frames[index];
      if (!frame) {
        continue;
      }
      if (signal?.aborted) {
        throw new ReplayError("Replay aborted");
      }
      const simulatedDelay = Math.max(0, frame.at - previousAt);
      await waitForFrame(db, simulatedDelay, options.speed, wait, signal);
      store.begin();
      try {
        for (const action of frame.actions) {
          applyAction(store, sessionKey, action);
          actionCount += 1;
        }
        store.commit();
      } catch (error) {
        store.rollback();
        throw error;
      }
      previousAt = frame.at;
      const progress = frames.length === 1 ? 100 : Math.round(((index + 1) / frames.length) * 100);
      if (index === 0 || index === frames.length - 1 || progress % 10 === 0) {
        logger.info(
          `replay ${options.fixture.race} ${progress}% frame ${index + 1}/${frames.length}`,
        );
      }
    }
    return {
      race: options.fixture.race,
      sessionKey,
      frames: frames.length,
      actions: actionCount,
      simulatedMs: lastAt - firstAt,
      realMs: Date.now() - started,
    };
  } finally {
    store.close();
  }
}

async function waitForFrame(
  db: ReturnType<typeof initDb>,
  simulatedDelta: number,
  fallbackSpeed: number,
  wait: (milliseconds: number, signal?: AbortSignal) => Promise<boolean>,
  signal?: AbortSignal,
): Promise<void> {
  let remaining = simulatedDelta;
  while (true) {
    const control = await waitUntilPlaying(db, fallbackSpeed, wait, signal);
    if (remaining <= 0) {
      return;
    }
    const wallDelay = Math.max(
      1,
      Math.min(Math.round(remaining / control.speed), REPLAY_CONTROL_POLL_MS),
    );
    if (await wait(wallDelay, signal)) {
      throw new ReplayError("Replay aborted");
    }
    remaining = Math.max(0, remaining - wallDelay * control.speed);
  }
}

async function waitUntilPlaying(
  db: ReturnType<typeof initDb>,
  fallbackSpeed: number,
  wait: (milliseconds: number, signal?: AbortSignal) => Promise<boolean>,
  signal?: AbortSignal,
) {
  while (true) {
    if (signal?.aborted) {
      throw new ReplayError("Replay aborted");
    }
    const control = readReplayControl(db, fallbackSpeed);
    if (control.state === "playing") {
      return control;
    }
    if (await wait(REPLAY_CONTROL_POLL_MS, signal)) {
      throw new ReplayError("Replay aborted");
    }
  }
}

export async function runReplaySessionFromEnv(
  env: Record<string, string | undefined> = process.env,
  logger?: Logger,
  signal?: AbortSignal,
): Promise<ReplayStats> {
  const config = loadReplayConfig(env);
  const fixture = await readReplayFixture(config.fixturePath);
  if (fixture.race !== config.race) {
    throw new ReplayError(
      `Fixture race ${fixture.race} does not match REPLAY_RACE=${config.race}`,
    );
  }
  logger?.info(
    `replay start: race=${config.race} speed=${config.speed}x fixture=${config.fixturePath} db=${config.dbPath}`,
  );
  const stats = await runReplaySession({
    fixture,
    dbPath: config.dbPath,
    speed: config.speed,
    reset: config.reset,
    logger,
    signal,
  });
  logger?.info(
    `replay complete: race=${stats.race} actions=${stats.actions} simulated=${Math.round(
      stats.simulatedMs / 1000,
    )}s real=${Math.round(stats.realMs / 1000)}s`,
  );
  return stats;
}

function applyAction(store: Store, sessionKey: number, action: ReplayAction): void {
  switch (action.kind) {
    case "session":
    case "session_end":
      store.upsertSession(action.record);
      break;
    case "drivers":
      store.upsertDrivers(sessionKey, action.records);
      break;
    case "stint":
      store.upsertStints(sessionKey, [action.record]);
      break;
    case "lap":
      store.upsertLaps(sessionKey, [action.record]);
      break;
    case "position":
      store.upsertPositions(sessionKey, [action.record]);
      break;
    case "track":
      store.upsertTrack(sessionKey, action.record);
      break;
    case "track_sample":
      store.upsertTrackSamples(sessionKey, action.records);
      break;
    case "interval":
      store.upsertIntervals(sessionKey, [action.record]);
      break;
    case "weather":
      store.upsertWeather(sessionKey, [action.record]);
      break;
    case "event":
      store.upsertEvents(sessionKey, [action.record]);
      break;
  }
}

function resetReplayCache(store: Store): void {
  store.db.exec(`
    DELETE FROM car_data;
    DELETE FROM track_sample;
    DELETE FROM interval;
    DELETE FROM weather;
    DELETE FROM track;
    DELETE FROM event;
    DELETE FROM stint;
    DELETE FROM "position";
    DELETE FROM lap;
    DELETE FROM driver;
    DELETE FROM session;
    DELETE FROM replay_control;
  `);
}

function groupActions(actions: ReplayAction[]): ReplayFrame[] {
  const sorted = [...actions].sort((left, right) => {
    if (left.at !== right.at) {
      return left.at - right.at;
    }
    if (left.order !== right.order) {
      return left.order - right.order;
    }
    return left.sequence - right.sequence;
  });
  const frames: ReplayFrame[] = [];
  for (const action of sorted) {
    const last = frames[frames.length - 1];
    if (last && last.at === action.at) {
      last.actions.push(action);
    } else {
      frames.push({ at: action.at, actions: [action] });
    }
  }
  return frames;
}

function withSession(
  value: unknown,
  field: string,
  sessionKey: number,
  meetingKey: number | null,
): JsonRecord {
  if (!isRecord(value)) {
    throw new ReplayError(`${field} must be a JSON object`);
  }
  return {
    session_key: sessionKey,
    meeting_key: meetingKey,
    ...value,
  };
}

function requireRecord(
  value: JsonRecord,
  key: string,
  source: string,
): JsonRecord {
  const record = value[key];
  if (!isRecord(record)) {
    throw new ReplayError(`${source}.${key} must be a JSON object`);
  }
  return record;
}

function optionalRecord(
  value: JsonRecord,
  key: string,
  source: string,
): JsonRecord | null {
  const raw = value[key];
  if (raw === undefined || raw === null) {
    return null;
  }
  if (!isRecord(raw)) {
    throw new ReplayError(`${source}.${key} must be a JSON object`);
  }
  return raw;
}

function requireArray(
  value: JsonRecord,
  key: string,
  source: string,
): unknown[] {
  const array = value[key];
  if (!Array.isArray(array)) {
    throw new ReplayError(`${source}.${key} must be a JSON array`);
  }
  return array;
}

function optionalArray(
  value: JsonRecord,
  key: string,
  source: string,
): unknown[] {
  const array = value[key];
  if (array === undefined || array === null) {
    return [];
  }
  if (!Array.isArray(array)) {
    throw new ReplayError(`${source}.${key} must be a JSON array`);
  }
  return array;
}

function requiredString(value: JsonRecord, key: string, source: string): string {
  const raw = value[key];
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new ReplayError(`${source}.${key} must be a non-empty string`);
  }
  return raw.trim();
}

function requiredInt(value: JsonRecord, key: string, source: string): number {
  const parsed = intOrNull(value[key]);
  if (parsed === null) {
    throw new ReplayError(`${source}.${key} must be an integer`);
  }
  return parsed;
}

function intOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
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
    throw new ReplayError(`${name} must be a number, got ${raw}`);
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
  throw new ReplayError(`${name} must be a boolean, got ${raw}`);
}

function timestamp(value: unknown, field: string): number {
  if (typeof value !== "string" || value.trim() === "") {
    throw new ReplayError(`${field} must be an ISO 8601 timestamp`);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new ReplayError(`${field} must be an ISO 8601 timestamp, got ${value}`);
  }
  return parsed;
}

function isFinishMessage(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const message = value.toUpperCase();
  return message.includes("FINISHED") || message.includes("CHEQUERED");
}

function sleep(
  milliseconds: number,
  signal?: AbortSignal,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(true);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timer);
      resolve(true);
    };
    timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(false);
    }, milliseconds);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
