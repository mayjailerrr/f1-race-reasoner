import { describe, expect, it } from "vitest";

import { JolpicaClient } from "../src/jolpica/client";
import { mapRace, parseLapTime } from "../src/jolpica/mapper";
import type { JolpicaRace } from "../src/jolpica/types";
import { jolpicaFixtureTransport } from "./helpers";

async function fixtureRace(): Promise<JolpicaRace> {
  const client = new JolpicaClient({ transport: jolpicaFixtureTransport() });
  const [season, drivers, results, laps, pitStops] = await Promise.all([
    client.fetchSeason(2024),
    client.fetchDrivers(2024),
    client.fetchRaceResults(2024, 1),
    client.fetchRaceLaps(2024, 1),
    client.fetchRacePitStops(2024, 1),
  ]);
  const schedule = season[0];
  if (!schedule) {
    throw new Error("fixture season is empty");
  }
  void drivers;
  return {
    ...schedule,
    Results: results.Results ?? [],
    Laps: laps.Laps ?? [],
    PitStops: pitStops.PitStops ?? [],
  };
}

describe("Jolpica mapper", () => {
  it("maps a race into session, driver, lap, position, stint, and event rows", async () => {
    const client = new JolpicaClient({ transport: jolpicaFixtureTransport() });
    const [race, drivers] = await Promise.all([
      fixtureRace(),
      client.fetchDrivers(2024),
    ]);
    const mapped = mapRace(race, 2024, drivers);

    expect(mapped.sessionKey).toBe(2024001);
    expect(mapped.session).toMatchObject({
      session_key: 2024001,
      meeting_key: 2024001,
      year: 2024,
      session_name: "Race",
      session_type: "Race",
      country_name: "Bahrain",
      location: "Sakhir",
      circuit_short_name: "Bahrain International Circuit",
      date_start: "2024-03-02T15:00:00Z",
      is_cancelled: 0,
    });

    expect(mapped.drivers).toHaveLength(2);
    expect(mapped.drivers[0]).toMatchObject({
      session_key: 2024001,
      driver_number: 1,
      full_name: "Max Verstappen",
      name_acronym: "VER",
      team_name: "Red Bull",
    });

    expect(mapped.laps).toHaveLength(6);
    expect(mapped.laps[0]).toMatchObject({
      session_key: 2024001,
      driver_number: 1,
      lap_number: 1,
      lap_duration: 97.294,
      is_pit_out_lap: 0,
    });
    expect(
      mapped.laps.find(
        (lap) => lap.driver_number === 1 && lap.lap_number === 3,
      ),
    ).toMatchObject({ is_pit_out_lap: 1 });

    expect(mapped.positions).toHaveLength(8);
    const finalPosition = mapped.positions.find(
      (position) =>
        position.driver_number === 1 &&
        position.date === "2024-03-02T15:00:04.000Z",
    );
    expect(finalPosition).toMatchObject({ position: 1 });

    expect(mapped.stints).toHaveLength(4);
    expect(
      mapped.stints.filter((stint) => stint.driver_number === 1),
    ).toEqual([
      expect.objectContaining({ stint_number: 1, lap_start: 1, lap_end: 2 }),
      expect.objectContaining({ stint_number: 2, lap_start: 3, lap_end: 3 }),
    ]);

    expect(mapped.events).toHaveLength(2);
    expect(
      mapped.events.find((event) => event.driver_number === 1),
    ).toMatchObject({
      category: "PitStop",
      lap_number: 2,
      message: "Pit stop 1: 24.418s",
      date: "2024-03-02T15:31:00Z",
    });
  });

  it("parses Ergast lap times", () => {
    expect(parseLapTime("1:37.294")).toBeCloseTo(97.294);
    expect(parseLapTime("37.294")).toBeCloseTo(37.294);
    expect(parseLapTime("1:02:03.500")).toBeCloseTo(3723.5);
    expect(parseLapTime(undefined)).toBeNull();
    expect(parseLapTime("not-a-time")).toBeNull();
  });
});
