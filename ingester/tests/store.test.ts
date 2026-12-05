import { join } from "node:path";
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

  it("normalizes compound codes", () => {
    expect(normalizeCompound("MEDIUM")).toBe("medium");
    expect(normalizeCompound(null)).toBe("unknown");
    expect(normalizeCompound(" ")).toBe("unknown");
  });
});
