import type { Config, Logger } from "../types";
import type { Store } from "../store";
import type { JolpicaClient } from "./client";
import { mapRace } from "./mapper";
import type { JolpicaRace } from "./types";

export const MVP_RACE_LIMIT = 3;

export interface JolpicaRunStats {
  year: number;
  races: number;
  drivers: number;
  laps: number;
  positions: number;
  stints: number;
  events: number;
}

export class JolpicaIngester {
  private readonly client: JolpicaClient;
  private readonly store: Store;
  private readonly config: Config;
  private readonly logger: Logger;

  constructor(
    client: JolpicaClient,
    store: Store,
    config: Config,
    logger: Logger,
  ) {
    this.client = client;
    this.store = store;
    this.config = config;
    this.logger = logger;
  }

  async runOnce(): Promise<JolpicaRunStats> {
    const { year, races } = await this.resolveRaces();
    const drivers = await this.client.fetchDrivers(year);
    const stats: JolpicaRunStats = {
      year,
      races: 0,
      drivers: 0,
      laps: 0,
      positions: 0,
      stints: 0,
      events: 0,
    };

    this.logger.info(
      `jolpica season ${year}: ingesting ${races.length} race(s) ` +
        `(${races.map((race) => `R${race.round}`).join(", ")})`,
    );

    for (const schedule of races) {
      const round = roundNumber(schedule);
      const [results, laps, pitStops] = await Promise.all([
        this.client.fetchRaceResults(year, round),
        this.client.fetchRaceLaps(year, round),
        this.client.fetchRacePitStops(year, round),
      ]);
      const race: JolpicaRace = {
        ...schedule,
        Results: results.Results ?? [],
        Laps: laps.Laps ?? [],
        PitStops: pitStops.PitStops ?? [],
      };
      const mapped = mapRace(race, year, drivers);

      this.store.begin();
      try {
        this.store.upsertSession(mapped.session);
        const driverCount = this.store.upsertDrivers(
          mapped.sessionKey,
          mapped.drivers,
        );
        const lapCount = this.store.upsertLaps(mapped.sessionKey, mapped.laps);
        const positionCount = this.store.upsertPositions(
          mapped.sessionKey,
          mapped.positions,
        );
        const stintCount = this.store.upsertStints(
          mapped.sessionKey,
          mapped.stints,
        );
        const eventCount = this.store.upsertEvents(
          mapped.sessionKey,
          mapped.events,
        );
        this.store.commit();

        stats.races += 1;
        stats.drivers += driverCount;
        stats.laps += lapCount;
        stats.positions += positionCount;
        stats.stints += stintCount;
        stats.events += eventCount;
      } catch (error) {
        this.store.rollback();
        throw error;
      }
    }

    return stats;
  }

  private async resolveRaces(): Promise<{
    year: number;
    races: JolpicaRace[];
  }> {
    if (this.config.year !== null) {
      const races = completedRaces(
        await this.client.fetchSeason(this.config.year),
      );
      if (races.length === 0) {
        throw new Error(
          `Jolpica has no completed races for year=${this.config.year}`,
        );
      }
      return {
        year: this.config.year,
        races: races.slice(-MVP_RACE_LIMIT),
      };
    }

    const currentYear = new Date().getUTCFullYear();
    for (const year of [currentYear, currentYear - 1]) {
      const races = completedRaces(await this.client.fetchSeason(year));
      if (races.length > 0) {
        return { year, races: races.slice(-MVP_RACE_LIMIT) };
      }
    }

    throw new Error(
      `Jolpica has no completed races for ${currentYear} or ${currentYear - 1}`,
    );
  }
}

function completedRaces(races: JolpicaRace[]): JolpicaRace[] {
  const today = new Date().toISOString().slice(0, 10);
  return races
    .filter((race) => !race.date || race.date <= today)
    .sort((a, b) => roundNumber(a) - roundNumber(b));
}

function roundNumber(race: JolpicaRace): number {
  const round = Number(race.round);
  if (!Number.isInteger(round) || round < 1) {
    throw new Error(`Jolpica race has an invalid round: ${String(race.round)}`);
  }
  return round;
}
