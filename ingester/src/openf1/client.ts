import type { JsonRecord } from "../types";
import type { OpenF1Api, Transport } from "./types";

export const DEFAULT_OPENF1_BASE_URL = "https://api.openf1.org/v1";

export class OpenF1Error extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenF1Error";
  }
}

export class OpenF1Client implements OpenF1Api {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  private readonly transport: Transport;

  constructor(options: {
    baseUrl?: string;
    timeoutMs?: number;
    transport?: Transport;
  } = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_OPENF1_BASE_URL).replace(
      /\/+$/,
      "",
    );
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.transport = options.transport ?? fetchJson;
  }

  async sessions(
    sessionKey: number | "latest" | null = null,
    year: number | null = null,
    filters: Record<string, unknown> = {},
  ): Promise<JsonRecord[]> {
    const params: Record<string, unknown> = {
      session_key: sessionKey,
      year,
      ...filters,
    };
    return this.get("sessions", params);
  }

  async latestSession(): Promise<JsonRecord> {
    const records = await this.sessions("latest");
    const session = records[0];
    if (!session) {
      throw new OpenF1Error("OpenF1 returned no latest session");
    }
    return session;
  }

  async drivers(sessionKey: number): Promise<JsonRecord[]> {
    return this.get("drivers", { session_key: sessionKey });
  }

  async laps(sessionKey: number): Promise<JsonRecord[]> {
    return this.get("laps", { session_key: sessionKey });
  }

  async positions(
    sessionKey: number,
    since: string | null = null,
  ): Promise<JsonRecord[]> {
    return this.get("position", {
      session_key: sessionKey,
      "date>": since,
    });
  }

  async carData(
    sessionKey: number,
    driverNumber: number,
    since: string | null = null,
  ): Promise<JsonRecord[]> {
    return this.get("car_data", {
      session_key: sessionKey,
      driver_number: driverNumber,
      "date>": since,
    });
  }

  async stints(sessionKey: number): Promise<JsonRecord[]> {
    return this.get("stints", { session_key: sessionKey });
  }

  async raceControl(
    sessionKey: number,
    since: string | null = null,
  ): Promise<JsonRecord[]> {
    return this.get("race_control", {
      session_key: sessionKey,
      "date>": since,
    });
  }

  private async get(
    endpoint: string,
    params: Record<string, unknown>,
  ): Promise<JsonRecord[]> {
    const url = new URL(`${this.baseUrl}/${endpoint.replace(/^\/+/, "")}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== null && value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }

    let payload: unknown;
    try {
      payload = await this.transport(url.toString(), this.timeoutMs);
    } catch (error) {
      if (error instanceof OpenF1Error) {
        throw error;
      }
      throw new OpenF1Error(
        `OpenF1 request failed for ${url.toString()}: ${errorMessage(error)}`,
      );
    }

    if (!Array.isArray(payload)) {
      throw new OpenF1Error(`OpenF1 ${endpoint} returned a non-list payload`);
    }
    return payload.filter(isRecord);
  }
}

export async function fetchJson(
  url: string,
  timeoutMs: number,
): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "f1-race-reasoner-ingester/0.1",
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new OpenF1Error(
      `OpenF1 request failed for ${url}: HTTP ${response.status}`,
    );
  }
  return response.json();
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
