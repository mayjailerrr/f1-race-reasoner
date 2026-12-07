import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { loadConfig, validateConfig } from "../src/config";
import { initDb } from "../src/db";
import { JolpicaClient } from "../src/jolpica/client";
import { JolpicaIngester } from "../src/jolpica/ingester";
import { Store } from "../src/store";
import type { Config } from "../src/types";
import {
  countRows,
  jolpicaFixtureTransport,
  makeTempDir,
  removeTempDir,
  silentLogger,
} from "./helpers";

function makeIngester(dir: string): {
  ingester: JolpicaIngester;
  store: Store;
} {
  const config: Config = {
    ...loadConfig({ JOLPICA_YEAR: "2024" }),
    source: "jolpica",
    dbPath: join(dir, "cache.db"),
  };
  validateConfig(config);
  const store = new Store(initDb(config.dbPath), config.source);
  const ingester = new JolpicaIngester(
    new JolpicaClient({ transport: jolpicaFixtureTransport() }),
    store,
    config,
    silentLogger,
  );
  return { ingester, store };
}

describe("JolpicaIngester", () => {
  it("ingests the three-race MVP snapshot from fixtures", async () => {
    const dir = makeTempDir();
    const { ingester, store } = makeIngester(dir);
    try {
      const started = Date.now();
      const stats = await ingester.runOnce();

      expect(stats).toEqual({
        year: 2024,
        races: 3,
        drivers: 6,
        laps: 18,
        positions: 24,
        stints: 12,
        events: 6,
      });
      expect(Date.now() - started).toBeLessThan(30_000);
      expect(countRows(store.db, "session")).toBe(3);
      expect(countRows(store.db, "driver")).toBe(6);
      expect(countRows(store.db, "lap")).toBe(18);
      expect(countRows(store.db, "position")).toBe(24);
      expect(countRows(store.db, "stint")).toBe(12);
      expect(countRows(store.db, "event")).toBe(6);
      expect(countRows(store.db, "car_data")).toBe(0);

      const latest = store.db
        .prepare(
          "SELECT session_key, source, date_start FROM session ORDER BY date_start DESC LIMIT 1",
        )
        .get() as {
        session_key: number;
        source: string;
        date_start: string;
      };
      expect(latest).toEqual({
        session_key: 2024003,
        source: "jolpica",
        date_start: "2024-03-24T04:00:00Z",
      });
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("is idempotent across repeated season snapshots", async () => {
    const dir = makeTempDir();
    const { ingester, store } = makeIngester(dir);
    try {
      await ingester.runOnce();
      const second = await ingester.runOnce();

      expect(second.races).toBe(3);
      expect(countRows(store.db, "session")).toBe(3);
      expect(countRows(store.db, "driver")).toBe(6);
      expect(countRows(store.db, "lap")).toBe(18);
      expect(countRows(store.db, "position")).toBe(24);
      expect(countRows(store.db, "stint")).toBe(12);
      expect(countRows(store.db, "event")).toBe(6);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });
});
