import type { DatabaseSync } from "node:sqlite";

import { utcNow } from "./db";

export const DEFAULT_REPLAY_CONTROL_SPEED = 10;

export type ReplayState = "playing" | "paused";

export interface ReplayControl {
  state: ReplayState;
  speed: number;
}

export function readReplayControl(
  db: DatabaseSync,
  fallbackSpeed = DEFAULT_REPLAY_CONTROL_SPEED,
): ReplayControl {
  let state: ReplayState = "playing";
  let speed = fallbackSpeed;
  const rows = db
    .prepare("SELECT key, value FROM replay_control")
    .all() as Array<{ key: string; value: string }>;
  for (const row of rows) {
    if (row.key === "state" && (row.value === "playing" || row.value === "paused")) {
      state = row.value;
    }
    if (row.key === "speed") {
      const parsed = Number(row.value);
      if (Number.isFinite(parsed) && parsed > 0) {
        speed = parsed;
      }
    }
  }
  return { state, speed };
}

export function writeReplayControl(
  db: DatabaseSync,
  control: ReplayControl,
): void {
  const statement = db.prepare(`
    INSERT INTO replay_control (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
  `);
  const now = utcNow();
  db.exec("BEGIN");
  try {
    statement.run("state", control.state, now);
    statement.run("speed", String(control.speed), now);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function ensureReplayControl(
  db: DatabaseSync,
  speed = DEFAULT_REPLAY_CONTROL_SPEED,
): void {
  const statement = db.prepare(`
    INSERT INTO replay_control (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO NOTHING
  `);
  const now = utcNow();
  statement.run("state", "playing", now);
  statement.run("speed", String(speed), now);
}
