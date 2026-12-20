import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { initDb } from "../src/db";
import { Store, normalizeCompound } from "../src/store";
import { countRows, makeTempDir, removeTempDir } from "./helpers";

describe("Store", () => {
  it("creates the schema and upserts idempotently", () => {
    const dir = makeTempDir();
    const store = new Store(initDb(join(dir, "cache.db")), "test");
    try {
      const session = {
        session_key: 9001,
        meeting_key: 101,
        year: 2024,
        session_name: "Race",
        session_type: "Race",
        country_name: "Testland",
        location: "Test City",
        circuit_short_name: "Test Circuit",
        date_start: "2024-01-02T13:00:00+00:00",
        date_end: "2024-01-02T15:00:00+00:00",
        is_cancelled: false,
      };
      const drivers = [
        { session_key: 9001, driver_number: 1, full_name: "Alex Driver" },
        { session_key: 9001, driver_number: 2, full_name: "Blair Driver" },
      ];
      const laps = [
        {
          session_key: 9001,
          driver_number: 1,
          lap_number: 1,
          lap_duration: 91.2,
          is_pit_out_lap: false,
          segments_sector_1: [2048, 2048],
        },
      ];
      const positions = [
        {
          session_key: 9001,
          driver_number: 1,
          date: "2024-01-02T13:00:00+00:00",
          position: 1,
        },
      ];
      const stints = [
        {
          session_key: 9001,
          driver_number: 1,
          stint_number: 1,
          lap_start: 1,
          lap_end: 10,
          compound: "SOFT",
          tyre_age_at_start: 0,
        },
        {
          session_key: 9001,
          driver_number: 1,
          stint_number: 2,
          lap_start: 11,
          lap_end: 20,
          compound: "SUPERSOFT",
          tyre_age_at_start: 0,
        },
      ];
      const events = [
        {
          session_key: 9001,
          date: "2024-01-02T13:00:00+00:00",
          category: "SessionStatus",
          message: "SESSION STARTED",
        },
      ];
      const carData = [
        {
          session_key: 9001,
          driver_number: 1,
          date: "2024-01-02T13:00:00.100000+00:00",
          rpm: 11000,
          speed: 280,
          n_gear: 7,
          throttle: 100,
          brake: 0,
          drs: 12,
        },
      ];

      store.begin();
      store.upsertSession(session);
      store.upsertDrivers(9001, drivers);
      store.upsertLaps(9001, laps);
      store.upsertPositions(9001, positions);
      store.upsertStints(9001, stints);
      store.upsertEvents(9001, events);
      store.upsertCarData(9001, carData);
      store.commit();

      expect(countRows(store.db, "session")).toBe(1);
      expect(countRows(store.db, "driver")).toBe(2);
      expect(countRows(store.db, "lap")).toBe(1);
      expect(countRows(store.db, "position")).toBe(1);
      expect(countRows(store.db, "stint")).toBe(2);
      expect(countRows(store.db, "event")).toBe(1);
      expect(countRows(store.db, "car_data")).toBe(1);

      const lap = store.db.prepare("SELECT * FROM lap").get() as {
        segments_sector_1: string;
        is_pit_out_lap: number;
      };
      expect(lap.segments_sector_1).toBe("[2048,2048]");
      expect(lap.is_pit_out_lap).toBe(0);

      const compounds = new Map(
        (
          store.db
            .prepare("SELECT code, display_name FROM compound")
            .all() as Array<{ code: string; display_name: string }>
        ).map((row) => [row.code, row.display_name]),
      );
      expect(compounds.get("soft")).toBe("Soft");
      expect(compounds.get("supersoft")).toBe("Supersoft");
      expect(store.lastCarDate(9001, 1)).toBe(
        "2024-01-02T13:00:00.100000+00:00",
      );
      expect(store.lastPositionDate(9001)).toBe(
        "2024-01-02T13:00:00+00:00",
      );
      expect(store.lastEventDate(9001)).toBe("2024-01-02T13:00:00+00:00");

      store.begin();
      store.upsertSession(session);
      store.upsertDrivers(9001, drivers);
      store.upsertLaps(9001, laps);
      store.upsertPositions(9001, positions);
      store.upsertStints(9001, stints);
      store.upsertEvents(9001, events);
      store.upsertCarData(9001, carData);
      store.commit();

      expect(countRows(store.db, "driver")).toBe(2);
      expect(countRows(store.db, "lap")).toBe(1);
      expect(countRows(store.db, "position")).toBe(1);
      expect(countRows(store.db, "stint")).toBe(2);
      expect(countRows(store.db, "event")).toBe(1);
      expect(countRows(store.db, "car_data")).toBe(1);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("uses a deterministic event key", () => {
    const dir = makeTempDir();
    const store = new Store(initDb(join(dir, "cache.db")), "test");
    try {
      store.upsertSession({ session_key: 9001 });
      const event = {
        session_key: 9001,
        date: "2024-01-02T13:00:00+00:00",
        category: "Flag",
        flag: "YELLOW",
        message: "YELLOW",
      };

      store.upsertEvents(9001, [event]);
      store.upsertEvents(9001, [{ ...event }]);

      expect(countRows(store.db, "event")).toBe(1);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("upserts race-pack tables and migrates session columns", () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "cache.db");
    try {
      const legacy = new DatabaseSync(dbPath);
      legacy.exec(`
        CREATE TABLE session (
            session_key INTEGER PRIMARY KEY,
            meeting_key INTEGER,
            year INTEGER,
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
        )
      `);
      legacy.close();

      const store = new Store(initDb(dbPath), "replay");
      try {
        const columns = (
          store.db.prepare("PRAGMA table_info(session)").all() as Array<{ name: string }>
        ).map((column) => column.name);
        expect(columns).toContain("round");
        expect(columns).toContain("track_source");

        store.upsertSession({
          session_key: 9655,
          meeting_key: 1240,
          year: 2024,
          round: 23,
          track_source: "real",
          session_name: "Qatar Grand Prix",
        });
        store.upsertTrackSamples(9655, [
          {
            driver_number: 1,
            date: "2024-12-01T16:03:42.341Z",
            lap_number: 1,
            p: 0.25,
          },
        ]);
        store.upsertIntervals(9655, [
          {
            driver_number: 1,
            date: "2024-12-01T16:03:42.341Z",
            gap_to_leader: 0,
            interval: 0,
          },
          {
            driver_number: 2,
            date: "2024-12-01T16:03:42.341Z",
            gap_to_leader: null,
            interval: null,
          },
        ]);
        store.upsertWeather(9655, [
          {
            date: "2024-12-01T16:03:42.341Z",
            air_temp: 24.5,
            track_temp: 27.2,
            rainfall: 1,
            humidity: 62,
            wind_speed: 2.1,
            wind_direction: 180,
          },
        ]);
        store.upsertTrack(9655, {
          source: "real",
          viewBox: "0 0 1000 700",
          path: [
            { x: 0, y: 0 },
            { x: 10, y: 10 },
            { x: 0, y: 0 },
          ],
        });

        expect(countRows(store.db, "track_sample")).toBe(1);
        expect(countRows(store.db, "interval")).toBe(2);
        expect(countRows(store.db, "weather")).toBe(1);
        expect(countRows(store.db, "track")).toBe(1);

        const session = store.db
          .prepare("SELECT round, track_source FROM session WHERE session_key = 9655")
          .get() as { round: number; track_source: string };
        expect(session).toEqual({ round: 23, track_source: "real" });
        const sample = store.db
          .prepare("SELECT progress, lap_number FROM track_sample")
          .get() as { progress: number; lap_number: number };
        expect(sample).toEqual({ progress: 0.25, lap_number: 1 });
        const interval = store.db
          .prepare("SELECT gap_to_leader, interval FROM interval WHERE driver_number = 2")
          .get() as { gap_to_leader: null; interval: null };
        expect(interval).toEqual({ gap_to_leader: null, interval: null });
        const weather = store.db
          .prepare("SELECT air_temp, rainfall, wind_direction FROM weather")
          .get() as { air_temp: number; rainfall: number; wind_direction: number };
        expect(weather).toEqual({ air_temp: 24.5, rainfall: 1, wind_direction: 180 });
        const track = store.db
          .prepare("SELECT view_box, path_json, source FROM track WHERE session_key = 9655")
          .get() as { view_box: string; path_json: string; source: string };
        expect(track.view_box).toBe("0 0 1000 700");
        expect(track.source).toBe("real");
        expect(JSON.parse(track.path_json)).toHaveLength(3);

        store.upsertTrackSamples(9655, [
          {
            driver_number: 1,
            date: "2024-12-01T16:03:42.341Z",
            lap_number: 2,
            p: 0.5,
          },
        ]);
        store.upsertTrack(9655, {
          source: "derived",
          view_box: "0 0 500 500",
          path: [{ x: 1, y: 1 }],
        });
        expect(countRows(store.db, "track_sample")).toBe(1);
        const updated = store.db
          .prepare("SELECT progress, lap_number FROM track_sample")
          .get() as { progress: number; lap_number: number };
        expect(updated).toEqual({ progress: 0.5, lap_number: 2 });
        const updatedTrack = store.db
          .prepare("SELECT source, view_box FROM track WHERE session_key = 9655")
          .get() as { source: string; view_box: string };
        expect(updatedTrack).toEqual({ source: "derived", view_box: "0 0 500 500" });
      } finally {
        store.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("normalizes compound codes", () => {
    expect(normalizeCompound("MEDIUM")).toBe("medium");
    expect(normalizeCompound(null)).toBe("unknown");
    expect(normalizeCompound(" ")).toBe("unknown");
  });
});
