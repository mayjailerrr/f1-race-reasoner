import { describe, expect, it } from "vitest";

import { ConfigError, loadConfig } from "../src/config";

describe("loadConfig", () => {
  it("uses jolpica and five seconds by default", () => {
    const config = loadConfig({});

    expect(config.source).toBe("jolpica");
    expect(config.openF1BaseUrl).toBe("https://api.openf1.org/v1");
    expect(config.jolpicaBaseUrl).toBe("https://api.jolpi.ca");
    expect(config.pollIntervalSeconds).toBe(5);
    expect(config.openF1CarDataEnabled).toBe(true);
    expect(config.dbPath).toBe("cache.db");
    expect(config.openF1SessionKey).toBeNull();
    expect(config.year).toBeNull();
  });

  it("reads environment overrides", () => {
    const config = loadConfig({
      INGESTER_SOURCE: "fixture",
      OPENF1_BASE_URL: "http://openf1.test/v1",
      JOLPICA_BASE_URL: "http://jolpica.test",
      JOLPICA_YEAR: "2023",
      OPENF1_SESSION_KEY: "1234",
      OPENF1_YEAR: "2024",
      POLL_INTERVAL_SECONDS: "1.5",
      INGESTER_DB_PATH: "/tmp/cache.db",
      INGESTER_FIXTURE_DIR: "/tmp/fixtures",
      INGESTER_CAR_DATA_ENABLED: "false",
      INGESTER_ONCE: "yes",
      INGESTER_MAX_POLLS: "3",
      INGESTER_LOG_LEVEL: "debug",
    });

    expect(config.source).toBe("fixture");
    expect(config.openF1BaseUrl).toBe("http://openf1.test/v1");
    expect(config.jolpicaBaseUrl).toBe("http://jolpica.test");
    expect(config.openF1SessionKey).toBe(1234);
    expect(config.year).toBe(2023);
    expect(config.pollIntervalSeconds).toBe(1.5);
    expect(config.dbPath).toBe("/tmp/cache.db");
    expect(config.fixtureDir).toBe("/tmp/fixtures");
    expect(config.openF1CarDataEnabled).toBe(false);
    expect(config.once).toBe(true);
    expect(config.maxPolls).toBe(3);
    expect(config.logLevel).toBe("DEBUG");
  });

  it("treats empty optional values and latest as unset", () => {
    const config = loadConfig({
      OPENF1_SESSION_KEY: "latest",
      OPENF1_YEAR: " ",
    });

    expect(config.openF1SessionKey).toBeNull();
    expect(config.year).toBeNull();
  });

  it.each([
    [{ INGESTER_SOURCE: "tape" }, /INGESTER_SOURCE/],
    [{ JOLPICA_BASE_URL: " " }, /JOLPICA_BASE_URL/],
    [{ JOLPICA_YEAR: "soon" }, /JOLPICA_YEAR/],
    [{ POLL_INTERVAL_SECONDS: "0" }, /POLL_INTERVAL_SECONDS/],
    [{ INGESTER_CAR_DATA_ENABLED: "maybe" }, /INGESTER_CAR_DATA_ENABLED/],
    [{ OPENF1_YEAR: "soon" }, /OPENF1_YEAR/],
    [{ INGESTER_MAX_POLLS: "0" }, /INGESTER_MAX_POLLS/],
    [{ INGESTER_BACKOFF_MAX_SECONDS: "1" }, /INGESTER_BACKOFF_MAX_SECONDS/],
  ])("rejects invalid environment %j", (env, message) => {
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(message);
  });
});
