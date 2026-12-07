import { afterEach, describe, expect, it, vi } from "vitest";

import { JolpicaClient, fetchJson } from "../src/jolpica/client";
import type { Transport } from "../src/jolpica/client";
import type { JolpicaRace } from "../src/jolpica/types";
import { jolpicaFixtureTransport } from "./helpers";

const race: JolpicaRace = {
  season: "2024",
  round: "1",
  raceName: "Bahrain Grand Prix",
  Circuit: {
    circuitId: "bahrain",
    circuitName: "Bahrain International Circuit",
    Location: { locality: "Sakhir", country: "Bahrain" },
  },
  date: "2024-03-02",
  time: "15:00:00Z",
};

describe("JolpicaClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches the season schedule with pagination parameters", async () => {
    const calls: string[] = [];
    const fixtures = jolpicaFixtureTransport();
    const transport: Transport = async (url, timeout) => {
      calls.push(url);
      return fixtures(url, timeout);
    };
    const client = new JolpicaClient({
      baseUrl: "https://api.jolpi.ca/",
      transport,
    });

    const races = await client.fetchSeason(2024);

    expect(races).toHaveLength(3);
    expect(races[0]?.round).toBe("1");
    expect(calls).toEqual([
      "https://api.jolpi.ca/ergast/f1/2024.json?limit=100&offset=0",
    ]);
  });

  it("fetches race results, laps, pit stops, and season drivers", async () => {
    const calls: string[] = [];
    const fixtures = jolpicaFixtureTransport();
    const transport: Transport = async (url, timeout) => {
      calls.push(url);
      return fixtures(url, timeout);
    };
    const client = new JolpicaClient({ transport });

    const [results, laps, pitStops, drivers] = await Promise.all([
      client.fetchRaceResults(2024, 1),
      client.fetchRaceLaps(2024, 1),
      client.fetchRacePitStops(2024, 1),
      client.fetchDrivers(2024),
    ]);

    expect(results.Results).toHaveLength(2);
    expect(laps.Laps).toHaveLength(3);
    expect(pitStops.PitStops).toHaveLength(2);
    expect(drivers).toHaveLength(2);
    expect(calls).toHaveLength(4);
    expect(calls).toEqual(
      expect.arrayContaining([
        "https://api.jolpi.ca/ergast/f1/2024/1/pitstops.json?limit=100&offset=0",
        "https://api.jolpi.ca/ergast/f1/2024/1/laps.json?limit=100&offset=0",
        "https://api.jolpi.ca/ergast/f1/2024/1/results.json?limit=100&offset=0",
        "https://api.jolpi.ca/ergast/f1/2024/drivers.json?limit=100&offset=0",
      ]),
    );
  });

  it("paginates race laps until the reported total is reached", async () => {
    const offsets: number[] = [];
    const transport: Transport = async (url) => {
      const offset = Number(new URL(url).searchParams.get("offset"));
      offsets.push(offset);
      const laps =
        offset === 0
          ? [
              { number: "1", Timings: [{ driverId: "max_verstappen" }] },
              { number: "2", Timings: [{ driverId: "max_verstappen" }] },
            ]
          : [{ number: "3", Timings: [{ driverId: "max_verstappen" }] }];
      return {
        MRData: {
          limit: "2",
          offset: String(offset),
          total: "3",
          RaceTable: { season: "2024", round: "1", Races: [{ ...race, Laps: laps }] },
        },
      };
    };
    const client = new JolpicaClient({ transport });

    const result = await client.fetchRaceLaps(2024, 1);

    expect(offsets).toEqual([0, 2]);
    expect(result.Laps).toHaveLength(3);
  });

  it("retries a transient rate limit", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          return new Response("", {
            status: 429,
            headers: { "retry-after": "0.001" },
          });
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    await expect(fetchJson("https://api.jolpi.ca/ergast/f1/2024.json", 1000))
      .resolves.toEqual({ ok: true });
    expect(calls).toBe(2);
  });

  it("rejects malformed payloads", async () => {
    const client = new JolpicaClient({
      transport: async () => ({ error: "nope" }),
    });

    await expect(client.fetchSeason(2024)).rejects.toThrow("non-MRData");
  });

  it("rejects a race response without a race", async () => {
    const client = new JolpicaClient({
      transport: async () => ({
        MRData: { RaceTable: { season: "2024", Races: [] } },
      }),
    });

    await expect(client.fetchRaceResults(2024, 1)).rejects.toThrow(
      "missing a race",
    );
  });
});
