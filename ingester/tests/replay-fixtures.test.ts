import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { buildReplayTimeline, parseReplayFixture } from "../src/replay_session";
import type { JolpicaRace, JolpicaResponse } from "../src/jolpica/types";

interface FixtureCase {
  dir: string;
  raceName: string;
  winner: string;
  lapCount: number;
  timingCount: number;
  pitStopCount: number;
  replayRace: string;
  sessionKey: number;
}

const RACES: FixtureCase[] = [
  {
    dir: "2024_bahrain",
    raceName: "Bahrain Grand Prix",
    winner: "Verstappen",
    lapCount: 57,
    timingCount: 1129,
    pitStopCount: 43,
    replayRace: "replay_2024_bahrain",
    sessionKey: 2024001,
  },
  {
    dir: "2024_monza",
    raceName: "Italian Grand Prix",
    winner: "Leclerc",
    lapCount: 53,
    timingCount: 1008,
    pitStopCount: 30,
    replayRace: "replay_2024_monza_jolpica",
    sessionKey: 2024016,
  },
  {
    dir: "2024_abu_dhabi",
    raceName: "Abu Dhabi Grand Prix",
    winner: "Norris",
    lapCount: 58,
    timingCount: 1033,
    pitStopCount: 28,
    replayRace: "replay_2024_abu_dhabi",
    sessionKey: 2024024,
  },
];

const FIXTURES = join(process.cwd(), "replay", "fixtures");

describe("raw Jolpica replay snapshots", () => {
  for (const fixture of RACES) {
    it(`parses ${fixture.dir}`, async () => {
      const [results, laps, pitStops] = await Promise.all([
        readPayload(join(FIXTURES, fixture.dir, "results.json")),
        readPayload(join(FIXTURES, fixture.dir, "laps.json")),
        readPayload(join(FIXTURES, fixture.dir, "pitstops.json")),
      ]);
      const race = resultsRace(results, fixture.dir);
      const lapRace = resultsRace(laps, fixture.dir);
      const pitStopRace = resultsRace(pitStops, fixture.dir);

      expect(race.raceName).toBe(fixture.raceName);
      expect(race.Results).toHaveLength(20);
      expect(race.Results?.[0]?.Driver.familyName).toBe(fixture.winner);
      expect(lapRace.Laps).toHaveLength(fixture.lapCount);
      expect(lapRace.Laps?.flatMap((lap) => lap.Timings)).toHaveLength(
        fixture.timingCount,
      );
      expect(pitStopRace.PitStops).toHaveLength(fixture.pitStopCount);
      expect(laps.MRData?.total).toBe(String(fixture.lapCount));
      expect(new Set(lapRace.Laps?.map((lap) => lap.number)).size).toBe(
        fixture.lapCount,
      );

      for (const lap of lapRace.Laps ?? []) {
        const drivers = lap.Timings.map((timing) => timing.driverId);
        expect(new Set(drivers).size).toBe(drivers.length);
      }
    });
  }
});

describe("generated replay fixtures", () => {
  for (const fixture of RACES) {
    it(`loads and schedules ${fixture.replayRace}`, async () => {
      const payload = JSON.parse(
        await readFile(join(FIXTURES, `${fixture.replayRace}.json`), "utf8"),
      ) as unknown;
      const replay = parseReplayFixture(payload, fixture.replayRace);
      const frames = buildReplayTimeline(replay);

      expect(replay.race).toBe(fixture.replayRace);
      expect(replay.session.session_key).toBe(fixture.sessionKey);
      expect(replay.drivers).toHaveLength(20);
      expect(replay.laps).toHaveLength(fixture.timingCount);
      expect(replay.stints.length).toBeGreaterThan(0);
      expect(replay.positions.length).toBeGreaterThan(fixture.lapCount);
      expect(replay.raceControl.map((event) => event.message)).toEqual([
        "SESSION STARTED",
        "TRACK LIMITS AT TURN 4",
        "UNSAFE RELEASE",
        "VIRTUAL SAFETY CAR DEPLOYED",
        "VSC DELTA 0.8",
        "SAFETY CAR DEPLOYED",
        "OVERTAKE UNDER SAFETY CAR",
        "BLUE FLAG IGNORED",
        "TRACK LIMITS AT TURN 11",
        "UNDER INVESTIGATION",
        "YELLOW FLAG IN SECTOR 2",
        "YELLOW FLAG CLEARED",
        "TIME PENALTY 5 SECONDS",
        "SESSION FINISHED",
      ]);
      expect(frames[0]?.actions.some((action) => action.kind === "session")).toBe(
        true,
      );
      expect(
        frames[frames.length - 1]?.actions.some(
          (action) => action.kind === "session_end",
        ),
      ).toBe(true);
    });
  }
});

async function readPayload(path: string): Promise<JolpicaResponse> {
  return JSON.parse(await readFile(path, "utf8")) as JolpicaResponse;
}

function resultsRace(payload: JolpicaResponse, source: string): JolpicaRace {
  const race = payload.MRData?.RaceTable?.Races?.[0];
  if (race === undefined) {
    throw new Error(`${source} has no MRData.RaceTable.Races[0]`);
  }
  return race;
}
