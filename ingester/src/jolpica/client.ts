import type {
  JolpicaDriver,
  JolpicaMrData,
  JolpicaRace,
  JolpicaResponse,
} from "./types";

export const DEFAULT_BASE_URL = "https://api.jolpi.ca";
export const PAGE_LIMIT = 100;

const MAX_PAGES = 100;

export type Transport = (url: string, timeoutMs: number) => Promise<unknown>;

export class JolpicaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JolpicaError";
  }
}

export class JolpicaClient {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  private readonly transport: Transport;

  constructor(
    options: {
      baseUrl?: string;
      timeoutMs?: number;
      transport?: Transport;
    } = {},
  ) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.transport = options.transport ?? fetchJson;
  }

  async fetchSeason(year: number): Promise<JolpicaRace[]> {
    const races: JolpicaRace[] = [];
    let offset = 0;

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data } = await this.get(`/ergast/f1/${year}.json`, offset);
      const table = data.RaceTable;
      if (!table || !Array.isArray(table.Races)) {
        throw new JolpicaError("Jolpica season response is missing RaceTable");
      }
      races.push(...table.Races);
      const total = Math.max(numberValue(data.total, races.length), races.length);
      const limit = pageLimit(data.limit);
      offset += limit;
      if (offset >= total) {
        return races;
      }
    }

    throw new JolpicaError(`Jolpica season ${year} exceeded ${MAX_PAGES} pages`);
  }

  async fetchRaceResults(year: number, round: number): Promise<JolpicaRace> {
    return this.fetchRaceData(year, round, "results");
  }

  async fetchRaceLaps(year: number, round: number): Promise<JolpicaRace> {
    return this.fetchRaceData(year, round, "laps");
  }

  async fetchRacePitStops(year: number, round: number): Promise<JolpicaRace> {
    return this.fetchRaceData(year, round, "pitstops");
  }

  async fetchDrivers(year: number): Promise<JolpicaDriver[]> {
    const drivers: JolpicaDriver[] = [];
    let offset = 0;

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data } = await this.get(`/ergast/f1/${year}/drivers.json`, offset);
      const table = data.DriverTable;
      if (!table || !Array.isArray(table.Drivers)) {
        throw new JolpicaError("Jolpica drivers response is missing DriverTable");
      }
      drivers.push(...table.Drivers);
      const total = Math.max(
        numberValue(data.total, drivers.length),
        drivers.length,
      );
      const limit = pageLimit(data.limit);
      offset += limit;
      if (offset >= total) {
        return drivers;
      }
    }

    throw new JolpicaError(
      `Jolpica drivers for ${year} exceeded ${MAX_PAGES} pages`,
    );
  }

  private async fetchRaceData(
    year: number,
    round: number,
    endpoint: "results" | "laps" | "pitstops",
  ): Promise<JolpicaRace> {
    let merged: JolpicaRace | null = null;
    let offset = 0;

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data } = await this.get(
        `/ergast/f1/${year}/${round}/${endpoint}.json`,
        offset,
      );
      const table = data.RaceTable;
      const race = table?.Races?.[0];
      if (!table || !race) {
        throw new JolpicaError(
          `Jolpica ${endpoint} response is missing a race for ${year} round ${round}`,
        );
      }
      merged = merged === null ? { ...race } : mergeRace(merged, race);
      const total = Math.max(
        numberValue(data.total, endpointItemCount(merged, endpoint)),
        endpointItemCount(merged, endpoint),
      );
      const limit = pageLimit(data.limit);
      offset += limit;
      if (offset >= total) {
        return merged;
      }
    }

    throw new JolpicaError(
      `Jolpica ${endpoint} for ${year} round ${round} exceeded ${MAX_PAGES} pages`,
    );
  }

  private async get(
    path: string,
    offset: number,
  ): Promise<{ data: JolpicaMrData }> {
    const url = new URL(`${this.baseUrl}${path}`);
    url.searchParams.set("limit", String(PAGE_LIMIT));
    url.searchParams.set("offset", String(offset));

    let payload: unknown;
    try {
      payload = await this.transport(url.toString(), this.timeoutMs);
    } catch (error) {
      if (error instanceof JolpicaError) {
        throw error;
      }
      throw new JolpicaError(
        `Jolpica request failed for ${url.toString()}: ${errorMessage(error)}`,
      );
    }

    const data = asMrData(payload);
    if (!data) {
      throw new JolpicaError(
        `Jolpica returned a non-MRData payload for ${url.toString()}`,
      );
    }
    return { data };
  }
}

export async function fetchJson(
  url: string,
  timeoutMs: number,
): Promise<unknown> {
  const maxAttempts = 5;
  let delayMs = 500;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "f1-race-reasoner-ingester/0.1",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.ok) {
      return response.json();
    }

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === maxAttempts) {
      throw new JolpicaError(
        `Jolpica request failed for ${url}: HTTP ${response.status}`,
      );
    }

    const retryAfter = Number(response.headers.get("retry-after"));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter * 1000
      : delayMs;
    await sleep(waitMs);
    delayMs = Math.min(delayMs * 2, 8_000);
  }

  throw new JolpicaError(`Jolpica request failed for ${url}: retries exhausted`);
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function mergeRace(target: JolpicaRace, incoming: JolpicaRace): JolpicaRace {
  if (incoming.Results) {
    target.Results = [...(target.Results ?? []), ...incoming.Results];
  }
  if (incoming.Laps) {
    target.Laps = [...(target.Laps ?? []), ...incoming.Laps];
  }
  if (incoming.PitStops) {
    target.PitStops = [...(target.PitStops ?? []), ...incoming.PitStops];
  }
  return target;
}

function endpointItemCount(
  race: JolpicaRace,
  endpoint: "results" | "laps" | "pitstops",
): number {
  if (endpoint === "results") {
    return race.Results?.length ?? 0;
  }
  if (endpoint === "laps") {
    return race.Laps?.length ?? 0;
  }
  return race.PitStops?.length ?? 0;
}

function pageLimit(value: unknown): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : PAGE_LIMIT;
}

function numberValue(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function asMrData(payload: unknown): JolpicaMrData | null {
  if (!isRecord(payload) || !isRecord(payload.MRData)) {
    return null;
  }
  return (payload as JolpicaResponse).MRData ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
