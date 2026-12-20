import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import {
  buildReplayTimeline,
  loadReplayConfig,
  parseReplayFixture,
  readReplayFixture,
  runReplaySession,
  type ReplayFixture,
} from "../src/replay_session";
import { initDb } from "../src/db";
import {
  readReplayControl,
  writeReplayControl,
} from "../src/replay_control";
import {
  countRows,
  makeTempDir,
  removeTempDir,
  silentLogger,
} from "./helpers";

function rawFixture(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const { raceControl, ...rest } = fixture();
  return { ...rest, race_control: raceControl, ...overrides };
}

function fixture(overrides: Partial<ReplayFixture> = {}): ReplayFixture {
  return {
    schemaVersion: 1,
    race: "test_race",
    session: {
      session_key: 42,
      meeting_key: 7,
      year: 2024,
      session_name: "Test Grand Prix",
      session_type: "Race",
      country_name: "Testland",
      location: "Test City",
      circuit_short_name: "Test Circuit",
      date_start: "2024-01-01T00:00:00+00:00",
      date_end: null,
      is_cancelled: false,
    },
    drivers: [
      {
        driver_number: 1,
        full_name: "Max Verstappen",
        last_name: "Verstappen",
        name_acronym: "VER",
        team_name: "Red Bull Racing",
      },
    ],
    stints: [
      {
        driver_number: 1,
        stint_number: 1,
        lap_start: 1,
        lap_end: 2,
        compound: "SOFT",
        tyre_age_at_start: 0,
      },
    ],
    laps: [
      {
        driver_number: 1,
        lap_number: 1,
        date_start: "2024-01-01T00:00:00+00:00",
        lap_duration: 1,
      },
      {
        driver_number: 1,
        lap_number: 2,
        date_start: "2024-01-01T00:00:01+00:00",
        lap_duration: 1,
      },
    ],
    positions: [
      {
        date: "2024-01-01T00:00:00+00:00",
        driver_number: 1,
        position: 1,
      },
    ],
    raceControl: [
      {
        date: "2024-01-01T00:00:00+00:00",
        driver_number: null,
        lap_number: null,
        category: "SessionStatus",
        message: "SESSION STARTED",
      },
    ],
    ...overrides,
  };
}

describe("replay fixtures", () => {
  it("parses the checked-in Monza fixture", async () => {
    const replay = await readReplayFixture(
      join(process.cwd(), "replay", "fixtures", "replay_2024_monza.json"),
    );

    expect(replay.race).toBe("replay_2024_monza");
    expect(replay.session.session_key).toBe(20240901);
    expect(replay.drivers).toHaveLength(5);
    expect(replay.laps).toHaveLength(75);
    expect(replay.raceControl.some((event) => event.message === "SESSION FINISHED")).toBe(true);
  });

  it("fills session and meeting keys on child records", () => {
    const replay = parseReplayFixture(rawFixture());

    expect(replay.drivers[0]?.session_key).toBe(42);
    expect(replay.drivers[0]?.meeting_key).toBe(7);
    expect(replay.laps[0]?.session_key).toBe(42);
  });

  it("rejects malformed fixtures", () => {
    expect(() => parseReplayFixture({ schemaVersion: 2, race: "x" })).toThrow(/session/);
    expect(() => parseReplayFixture({ schemaVersion: 3 })).toThrow(/schemaVersion/);
    expect(() => parseReplayFixture({ schemaVersion: 1, race: "x" })).toThrow(/session/);
    expect(() =>
      parseReplayFixture({
        schemaVersion: 1,
        race: "x",
        session: { session_key: 1, date_start: "2024-01-01T00:00:00Z" },
        drivers: [],
        stints: [],
        laps: [],
        positions: [],
      }),
    ).toThrow(/race_control/);
  });

  it("parses v2 packs and normalizes pack fields", () => {
    const replay = parseReplayFixture({
      ...rawFixture(),
      schemaVersion: 2,
      provenance: { source: "synthetic", sourceUrl: "synthetic" },
      session: {
        ...fixture().session,
        round: 5,
        track_source: "derived",
      },
      weather: [
        {
          date: "2024-01-01T00:00:00Z",
          air_temp: 20,
          track_temp: 25,
          rainfall: 0,
        },
      ],
      intervals: [
        {
          date: "2024-01-01T00:00:00Z",
          driver_number: 1,
          gap_to_leader: 0,
          interval: 0,
        },
      ],
      track: {
        source: "derived",
        viewBox: "0 0 1000 700",
        path: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
          { x: 1, y: 2 },
        ],
      },
      progress: [
        {
          driver_number: 1,
          date: "2024-01-01T00:00:00.500Z",
          lap_number: 1,
          p: 0.25,
        },
      ],
    });

    expect(replay.schemaVersion).toBe(2);
    expect(replay.session.round).toBe(5);
    expect(replay.session.track_source).toBe("derived");
    expect(replay.weather).toHaveLength(1);
    expect(replay.intervals).toHaveLength(1);
    expect(replay.progress?.[0]?.progress).toBe(0.25);
    expect(replay.track?.view_box).toBe("0 0 1000 700");
    expect(replay.track?.path).toHaveLength(3);
  });

  it("defaults missing v2 fields to empty", () => {
    const replay = parseReplayFixture(rawFixture({ schemaVersion: 2 }));

    expect(replay.weather).toEqual([]);
    expect(replay.intervals).toEqual([]);
    expect(replay.progress).toEqual([]);
    expect(replay.track).toBeNull();
  });
});

describe("replay timeline", () => {
  it("schedules laps at completion and appends a finish event", () => {
    const frames = buildReplayTimeline(fixture());

    expect(frames[0]?.actions.map((action) => action.kind)).toEqual([
      "session",
      "drivers",
      "stint",
      "position",
      "event",
    ]);
    expect(frames[1]?.at).toBe(Date.parse("2024-01-01T00:00:01+00:00"));
    expect(frames[1]?.actions.map((action) => action.kind)).toContain("lap");

    const last = frames[frames.length - 1];
    expect(last?.actions.map((action) => action.kind)).toEqual([
      "lap",
      "event",
      "session_end",
    ]);
    const finish = last?.actions[1];
    expect(finish?.kind).toBe("event");
    if (finish?.kind === "event") {
      expect(finish.record.message).toBe("SESSION FINISHED");
    }
    const sessionEnd = last?.actions[2];
    expect(sessionEnd?.kind).toBe("session_end");
    if (sessionEnd?.kind === "session_end") {
      expect(sessionEnd.record.date_end).toBe("2024-01-01T00:00:02.000Z");
    }
  });

  it("keeps an explicit finish event and is deterministic", () => {
    const withFinish = fixture({
      raceControl: [
        {
          date: "2024-01-01T00:00:03+00:00",
          driver_number: null,
          lap_number: 2,
          category: "SessionStatus",
          message: "SESSION FINISHED",
        },
      ],
    });
    const first = buildReplayTimeline(withFinish);
    const second = buildReplayTimeline(withFinish);

    expect(first).toEqual(second);
    const finishEvents = first
      .flatMap((frame) => frame.actions)
      .filter((action) => action.kind === "event" && action.record.message === "SESSION FINISHED");
    expect(finishEvents).toHaveLength(1);
  });

  it("batches v2 track samples per simulated second", () => {
    const v2 = fixture({
      schemaVersion: 2,
      weather: [
        {
          date: "2024-01-01T00:00:01Z",
          air_temp: 20,
          track_temp: 24,
          rainfall: 0,
          humidity: 50,
          wind_speed: 1.5,
          wind_direction: 90,
        },
      ],
      intervals: [
        {
          date: "2024-01-01T00:00:01Z",
          driver_number: 1,
          gap_to_leader: 0,
          interval: 0,
        },
      ],
      track: {
        source: "real",
        viewBox: "0 0 1000 700",
        path: [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
          { x: 0, y: 0 },
        ],
      },
      progress: [
        { driver_number: 1, date: "2024-01-01T00:00:00.100Z", lap_number: 1, p: 0.1 },
        { driver_number: 1, date: "2024-01-01T00:00:00.900Z", lap_number: 1, p: 0.2 },
        { driver_number: 1, date: "2024-01-01T00:00:01.200Z", lap_number: 1, p: 0.3 },
      ],
    });
    const frames = buildReplayTimeline(v2);
    const actions = frames.flatMap((frame) => frame.actions);

    expect(frames[0]?.actions.map((action) => action.kind)).toContain("track");
    const trackSamples = actions.filter((action) => action.kind === "track_sample");
    expect(trackSamples).toHaveLength(2);
    expect(trackSamples[0]?.at).toBe(Date.parse("2024-01-01T00:00:00Z"));
    if (trackSamples[0]?.kind === "track_sample") {
      expect(trackSamples[0].records).toHaveLength(2);
    }
    expect(trackSamples[1]?.at).toBe(Date.parse("2024-01-01T00:00:01Z"));
    expect(actions.some((action) => action.kind === "weather")).toBe(true);
    expect(actions.some((action) => action.kind === "interval")).toBe(true);
  });

  it("rejects a stint without a matching lap start", () => {
    expect(() =>
      buildReplayTimeline(
        fixture({
          stints: [
            {
              driver_number: 1,
              stint_number: 1,
              lap_start: 9,
              lap_end: 10,
              compound: "SOFT",
            },
          ],
        }),
      ),
    ).toThrow(/lap 9/);
  });
});

describe("replay execution", () => {
  it("replays a committed v2 race pack into all new tables", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "replay.db");
    try {
      const replay = await readReplayFixture(
        join(process.cwd(), "replay", "packs", "2024_qatar_safety_car.json"),
      );
      expect(replay.schemaVersion).toBe(2);
      expect(replay.session.round).toBe(23);
      expect(replay.session.track_source).toBe("real");
      expect(replay.track?.view_box).toBe("0 0 1000 700");
      expect(replay.progress?.length).toBeGreaterThan(0);
      expect(replay.intervals?.length).toBeGreaterThan(0);
      expect(replay.weather?.length).toBeGreaterThan(0);

      const frames = buildReplayTimeline(replay);
      const trackBatches = frames
        .flatMap((frame) => frame.actions)
        .filter((action) => action.kind === "track_sample");
      const buckets = new Set(
        (replay.progress ?? []).map((sample) =>
          Math.floor(
            (Date.parse(String(sample.date)) -
              Date.parse(String(replay.session.date_start))) /
              1000,
          ),
        ),
      );
      expect(trackBatches).toHaveLength(buckets.size);

      const stats = await runReplaySession({
        fixture: replay,
        dbPath,
        speed: 1000,
        logger: silentLogger,
        wait: async () => false,
      });
      expect(stats.sessionKey).toBe(9655);
      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "track_sample")).toBe(replay.progress?.length);
        expect(countRows(db, "interval")).toBe(replay.intervals?.length);
        expect(countRows(db, "weather")).toBe(replay.weather?.length);
        expect(countRows(db, "track")).toBe(1);
        const session = db
          .prepare("SELECT round, track_source FROM session WHERE session_key = 9655")
          .get() as { round: number; track_source: string };
        expect(session).toEqual({ round: 23, track_source: "real" });
        const track = db.prepare("SELECT * FROM track WHERE session_key = 9655").get() as {
          source: string;
          view_box: string;
          path_json: string;
        };
        expect(track.source).toBe("real");
        expect(track.view_box).toBe("0 0 1000 700");
        expect(JSON.parse(track.path_json)).toEqual(replay.track?.path);
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("writes the replay timeline to SQLite", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "replay.db");
    try {
      const stats = await runReplaySession({
        fixture: fixture(),
        dbPath,
        speed: 1000,
        logger: silentLogger,
        wait: async () => false,
      });
      const db = new DatabaseSync(dbPath);
      try {
        expect(stats.sessionKey).toBe(42);
        expect(stats.simulatedMs).toBe(2000);
        expect(countRows(db, "session")).toBe(1);
        expect(countRows(db, "driver")).toBe(1);
        expect(countRows(db, "lap")).toBe(2);
        expect(countRows(db, "stint")).toBe(1);
        expect(countRows(db, "position")).toBe(1);
        expect(countRows(db, "event")).toBe(2);
        const session = db
          .prepare("SELECT source, date_end FROM session WHERE session_key = 42")
          .get() as { source: string; date_end: string };
        expect(session.source).toBe("replay");
        expect(session.date_end).toBe("2024-01-01T00:00:02.000Z");
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("honors pause and live speed changes", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "replay.db");
    let polls = 0;
    const waits: number[] = [];
    try {
      const stats = await runReplaySession({
        fixture: fixture(),
        dbPath,
        speed: 1,
        logger: silentLogger,
        wait: async (milliseconds) => {
          polls += 1;
          waits.push(milliseconds);
          const db = new DatabaseSync(dbPath);
          try {
            if (polls === 1) {
              writeReplayControl(db, { state: "paused", speed: 1 });
            }
            if (polls === 5) {
              expect(countRows(db, "lap")).toBe(0);
              writeReplayControl(db, { state: "playing", speed: 100 });
            }
          } finally {
            db.close();
          }
          return false;
        },
      });

      expect(polls).toBeGreaterThanOrEqual(6);
      expect(waits.some((milliseconds) => milliseconds <= 10)).toBe(true);
      expect(stats.actions).toBe(9);
      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "lap")).toBe(2);
        expect(readReplayControl(db)).toEqual({ state: "playing", speed: 100 });
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("persists replay control defaults and updates", () => {
    const dir = makeTempDir();
    const db = initDb(join(dir, "replay.db"));
    try {
      expect(readReplayControl(db)).toEqual({ state: "playing", speed: 10 });
      writeReplayControl(db, { state: "paused", speed: 0.5 });
      expect(readReplayControl(db)).toEqual({ state: "paused", speed: 0.5 });
    } finally {
      db.close();
      removeTempDir(dir);
    }
  });

  it("resets previous cache rows", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "replay.db");
    try {
      await runReplaySession({
        fixture: fixture(),
        dbPath,
        speed: 1000,
        wait: async () => false,
      });
      await runReplaySession({
        fixture: fixture({
          race: "second_race",
          session: {
            ...fixture().session,
            session_key: 99,
            session_name: "Second Grand Prix",
          },
          drivers: [{ driver_number: 2, last_name: "Driver", team_name: "Test Team" }],
          stints: [],
          laps: [],
          positions: [],
          raceControl: [],
        }),
        dbPath,
        speed: 1000,
        wait: async () => false,
      });
      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "session")).toBe(1);
        expect(countRows(db, "driver")).toBe(1);
        const session = db.prepare("SELECT session_key FROM session").get() as {
          session_key: number;
        };
        expect(session.session_key).toBe(99);
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });
});

describe("replay configuration", () => {
  it("uses safe defaults", () => {
    const config = loadReplayConfig({});

    expect(config.race).toBe("replay_2024_monza");
    expect(config.speed).toBe(10);
    expect(config.fixturePath).toBe("replay/fixtures/replay_2024_monza.json");
    expect(config.reset).toBe(true);
  });

  it("rejects unsafe races and speeds", () => {
    expect(() => loadReplayConfig({ REPLAY_RACE: "../escape" })).toThrow(/REPLAY_RACE/);
    expect(() => loadReplayConfig({ REPLAY_SPEED: "0" })).toThrow(/REPLAY_SPEED/);
    expect(() => loadReplayConfig({ REPLAY_RESET: "maybe" })).toThrow(/REPLAY_RESET/);
  });
});
