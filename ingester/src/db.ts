import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS session (
    session_key INTEGER PRIMARY KEY,
    meeting_key INTEGER,
    year INTEGER,
    round INTEGER,
    track_source TEXT,
    session_name TEXT,
    session_type TEXT,
    country_name TEXT,
    location TEXT,
    circuit_short_name TEXT,
    date_start TEXT,
    date_end TEXT,
    is_cancelled INTEGER,
    source TEXT NOT NULL DEFAULT 'live',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS driver (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    driver_number INTEGER NOT NULL,
    meeting_key INTEGER,
    broadcast_name TEXT,
    full_name TEXT,
    name_acronym TEXT,
    team_name TEXT,
    team_colour TEXT,
    first_name TEXT,
    last_name TEXT,
    headshot_url TEXT,
    country_code TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (session_key, driver_number)
);

CREATE TABLE IF NOT EXISTS compound (
    code TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    is_wet INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lap (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    driver_number INTEGER NOT NULL,
    lap_number INTEGER NOT NULL,
    meeting_key INTEGER,
    date_start TEXT,
    lap_duration REAL,
    duration_sector_1 REAL,
    duration_sector_2 REAL,
    duration_sector_3 REAL,
    i1_speed REAL,
    i2_speed REAL,
    st_speed REAL,
    is_pit_out_lap INTEGER,
    segments_sector_1 TEXT,
    segments_sector_2 TEXT,
    segments_sector_3 TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (session_key, driver_number, lap_number)
);

CREATE TABLE IF NOT EXISTS "position" (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    meeting_key INTEGER,
    position INTEGER,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (session_key, driver_number, date)
);

CREATE TABLE IF NOT EXISTS stint (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    driver_number INTEGER NOT NULL,
    stint_number INTEGER NOT NULL,
    meeting_key INTEGER,
    lap_start INTEGER,
    lap_end INTEGER,
    compound TEXT REFERENCES compound(code),
    tyre_age_at_start INTEGER,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (session_key, driver_number, stint_number)
);

CREATE TABLE IF NOT EXISTS event (
    event_key TEXT PRIMARY KEY,
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    meeting_key INTEGER,
    date TEXT,
    driver_number INTEGER,
    lap_number INTEGER,
    category TEXT,
    flag TEXT,
    scope TEXT,
    sector INTEGER,
    qualifying_phase INTEGER,
    message TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS car_data (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    meeting_key INTEGER,
    rpm INTEGER,
    speed INTEGER,
    n_gear INTEGER,
    throttle INTEGER,
    brake INTEGER,
    drs INTEGER,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (session_key, driver_number, date)
);

CREATE TABLE IF NOT EXISTS replay_control (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS track_sample (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    lap_number INTEGER,
    progress REAL,
    PRIMARY KEY (session_key, driver_number, date)
);

CREATE TABLE IF NOT EXISTS interval (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    gap_to_leader REAL,
    interval REAL,
    PRIMARY KEY (session_key, driver_number, date)
);

CREATE TABLE IF NOT EXISTS weather (
    session_key INTEGER NOT NULL REFERENCES session(session_key) ON DELETE CASCADE,
    date TEXT NOT NULL,
    air_temp REAL,
    track_temp REAL,
    rainfall INTEGER,
    humidity REAL,
    wind_speed REAL,
    wind_direction REAL,
    PRIMARY KEY (session_key, date)
);

CREATE TABLE IF NOT EXISTS track (
    session_key INTEGER PRIMARY KEY REFERENCES session(session_key) ON DELETE CASCADE,
    path_json TEXT,
    view_box TEXT,
    source TEXT
);

CREATE INDEX IF NOT EXISTS idx_lap_session ON lap(session_key);
CREATE INDEX IF NOT EXISTS idx_position_session_date ON "position"(session_key, date);
CREATE INDEX IF NOT EXISTS idx_stint_session ON stint(session_key);
CREATE INDEX IF NOT EXISTS idx_event_session_date ON event(session_key, date);
CREATE INDEX IF NOT EXISTS idx_car_data_session_date ON car_data(session_key, date);
CREATE INDEX IF NOT EXISTS idx_track_sample_session_date ON track_sample(session_key, date);
CREATE INDEX IF NOT EXISTS idx_interval_session_date ON interval(session_key, date);
CREATE INDEX IF NOT EXISTS idx_weather_session_date ON weather(session_key, date);
`;

export const COMPOUNDS: Record<string, [string, number, number]> = {
  soft: ["Soft", 0, 1],
  medium: ["Medium", 0, 2],
  hard: ["Hard", 0, 3],
  intermediate: ["Intermediate", 1, 4],
  wet: ["Wet", 1, 5],
  unknown: ["Unknown", 0, 99],
};

export function utcNow(): string {
  return new Date().toISOString();
}

export function connect(path: string): DatabaseSync {
  if (path !== ":memory:") {
    mkdirSync(dirname(resolve(path)), { recursive: true });
  }
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  return db;
}

export function initDb(path: string): DatabaseSync {
  const db = connect(path);
  db.exec(SCHEMA_SQL);
  migrateDb(db);
  seedCompounds(db);
  return db;
}

function migrateDb(db: DatabaseSync): void {
  const columns = db
    .prepare("PRAGMA table_info(session)")
    .all() as Array<{ name: string }>;
  const names = new Set(columns.map((column) => column.name));
  if (!names.has("round")) {
    db.exec("ALTER TABLE session ADD COLUMN round INTEGER");
  }
  if (!names.has("track_source")) {
    db.exec("ALTER TABLE session ADD COLUMN track_source TEXT");
  }
}

export function seedCompounds(db: DatabaseSync): void {
  const statement = db.prepare(`
    INSERT INTO compound (code, display_name, is_wet, sort_order, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
        display_name = excluded.display_name,
        is_wet = excluded.is_wet,
        sort_order = excluded.sort_order,
        updated_at = excluded.updated_at
  `);
  const now = utcNow();
  db.exec("BEGIN");
  try {
    for (const [code, [displayName, isWet, sortOrder]] of Object.entries(
      COMPOUNDS,
    )) {
      statement.run(code, displayName, isWet, sortOrder, now);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
