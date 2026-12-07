import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { loadConfig, validateConfig } from "../src/config";
import { initDb } from "../src/db";
import { OpenF1FixtureClient } from "../src/openf1/fixture_client";
import { OpenF1Ingester } from "../src/openf1/ingester";
import type { OpenF1Api } from "../src/openf1/types";
import { Store } from "../src/store";
import type { Config } from "../src/types";
import {
  FIXTURES,
  countRows,
  makeTempDir,
  removeTempDir,
  silentLogger,
} from "./helpers";

function makeIngester(
  dir: string,
  overrides: Partial<Config> = {},
): { ingester: OpenF1Ingester; store: Store } {
  const config: Config = {
    ...loadConfig({}),
    source: "fixture",
    fixtureDir: FIXTURES,
    dbPath: join(dir, "cache.db"),
    pollIntervalSeconds: 0.01,
    backoffInitialSeconds: 0.01,
    backoffMaxSeconds: 0.02,
    ...overrides,
  };
  validateConfig(config);
  const store = new Store(initDb(config.dbPath), config.source);
  const ingester = new OpenF1Ingester(
    new OpenF1FixtureClient(FIXTURES),
    store,
    config,
    silentLogger,
  );
  return { ingester, store };
}

describe("OpenF1Ingester", () => {
  it("ingests the latest session", async () => {
    const dir = makeTempDir();
    const { ingester, store } = makeIngester(dir);
    try {
      const stats = await ingester.runOnce();

      expect(stats.sessionKey).toBe(9001);
      expect(stats.drivers).toBe(2);
      expect(stats.laps).toBe(3);
      expect(stats.positions).toBe(4);
      expect(stats.stints).toBe(3);
      expect(stats.events).toBe(2);
      expect(stats.carData).toBe(3);
      expect(countRows(store.db, "session")).toBe(1);
      expect(countRows(store.db, "driver")).toBe(2);
      expect(countRows(store.db, "lap")).toBe(3);
      expect(countRows(store.db, "position")).toBe(4);
      expect(countRows(store.db, "stint")).toBe(3);
      expect(countRows(store.db, "event")).toBe(2);
      expect(countRows(store.db, "car_data")).toBe(3);

      const session = store.db
        .prepare("SELECT * FROM session")
        .get() as { session_name: string; source: string };
      expect(session.session_name).toBe("Race");
      expect(session.source).toBe("fixture");
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("is idempotent and incremental for car data", async () => {
    const dir = makeTempDir();
    const { ingester, store } = makeIngester(dir);
    try {
      await ingester.runOnce();
      const second = await ingester.runOnce();

      expect(second.carData).toBe(0);
      expect(countRows(store.db, "driver")).toBe(2);
      expect(countRows(store.db, "lap")).toBe(3);
      expect(countRows(store.db, "position")).toBe(4);
      expect(countRows(store.db, "stint")).toBe(3);
      expect(countRows(store.db, "event")).toBe(2);
      expect(countRows(store.db, "car_data")).toBe(3);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("honors an explicit session key", async () => {
    const dir = makeTempDir();
    const { ingester, store } = makeIngester(dir, { openF1SessionKey: 9000 });
    try {
      const stats = await ingester.runOnce();

      expect(stats.sessionKey).toBe(9000);
      expect(stats.drivers).toBe(1);
      expect(stats.laps).toBe(0);
      expect(stats.carData).toBe(0);
      const session = store.db
        .prepare("SELECT * FROM session")
        .get() as { session_key: number };
      expect(session.session_key).toBe(9000);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("selects the latest session for a year", async () => {
    const dir = makeTempDir();
    const { ingester, store } = makeIngester(dir, { year: 2024 });
    try {
      const stats = await ingester.runOnce();

      expect(stats.sessionKey).toBe(9001);
      expect(countRows(store.db, "session")).toBe(2);
      expect(countRows(store.db, "driver")).toBe(2);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("stops after one pass when once is set", async () => {
    const dir = makeTempDir();
    const { ingester, store } = makeIngester(dir, { once: true });
    try {
      await ingester.runForever(new AbortController().signal);

      expect(countRows(store.db, "session")).toBe(1);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("retries with backoff and recovers", async () => {
    const dir = makeTempDir();
    const { store } = makeIngester(dir);
    const config: Config = {
      ...loadConfig({}),
      source: "fixture",
      fixtureDir: FIXTURES,
      dbPath: join(dir, "cache.db"),
      pollIntervalSeconds: 0.01,
      backoffInitialSeconds: 0.01,
      backoffMaxSeconds: 0.02,
      maxPolls: 2,
    };
    const base = new OpenF1FixtureClient(FIXTURES);
    let calls = 0;
    const flaky = new Proxy(base, {
      get(target, property, receiver) {
        if (property === "drivers") {
          return async (sessionKey: number) => {
            calls += 1;
            if (calls === 1) {
              throw new Error("transient");
            }
            return target.drivers(sessionKey);
          };
        }
        const value = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as OpenF1Api;
    const ingester = new OpenF1Ingester(flaky, store, config, silentLogger);

    try {
      await ingester.runForever(new AbortController().signal);

      expect(calls).toBe(2);
      expect(countRows(store.db, "session")).toBe(1);
      expect(countRows(store.db, "driver")).toBe(2);
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });

  it("fails fast in once mode", async () => {
    const dir = makeTempDir();
    const config: Config = {
      ...loadConfig({}),
      source: "live",
      dbPath: join(dir, "cache.db"),
      openF1SessionKey: 1,
      once: true,
    };
    const store = new Store(initDb(config.dbPath), config.source);
    const broken = {
      sessions: async () => [{ session_key: 1 }],
      drivers: async () => {
        throw new Error("boom");
      },
    } as unknown as OpenF1Api;
    const ingester = new OpenF1Ingester(broken, store, config, silentLogger);

    try {
      await expect(
        ingester.runForever(new AbortController().signal),
      ).rejects.toThrow("boom");
    } finally {
      store.close();
      removeTempDir(dir);
    }
  });
});
