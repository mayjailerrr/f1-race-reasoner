import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  OpenF1FixtureClient,
  OpenF1FixtureError,
} from "../src/openf1/fixture_client";
import { FIXTURES, makeTempDir, removeTempDir } from "./helpers";

describe("OpenF1FixtureClient", () => {
  it("finds the latest session by date_start", async () => {
    const client = new OpenF1FixtureClient(FIXTURES);

    await expect(client.latestSession()).resolves.toMatchObject({
      session_key: 9001,
    });
    await expect(client.sessions("latest")).resolves.toMatchObject([
      { session_key: 9001 },
    ]);
  });

  it("filters by year and session", async () => {
    const client = new OpenF1FixtureClient(FIXTURES);

    const sessions = await client.sessions(null, 2024);
    expect(sessions.map((session) => session.session_key)).toEqual([9000, 9001]);

    const drivers = await client.drivers(9001);
    expect(drivers.map((driver) => driver.driver_number)).toEqual([1, 2]);

    const olderDrivers = await client.drivers(9000);
    expect(olderDrivers[0]?.driver_number).toBe(9);
  });

  it("filters records by since", async () => {
    const client = new OpenF1FixtureClient(FIXTURES);

    const positions = await client.positions(
      9001,
      "2024-01-02T13:02:00+00:00",
    );
    const carData = await client.carData(
      9001,
      1,
      "2024-01-02T13:00:00.200000+00:00",
    );

    expect(positions).toHaveLength(2);
    expect(carData.map((row) => row.date)).toEqual([
      "2024-01-02T13:00:00.400000+00:00",
    ]);
  });

  it("treats missing files as empty", async () => {
    const dir = makeTempDir();
    try {
      const client = new OpenF1FixtureClient(dir);
      await expect(client.drivers(1)).resolves.toEqual([]);
    } finally {
      removeTempDir(dir);
    }
  });

  it("rejects a missing fixture directory", () => {
    expect(() => new OpenF1FixtureClient(join(FIXTURES, "missing"))).toThrow(
      OpenF1FixtureError,
    );
  });
});
