import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export const CAPTURE_ENDPOINTS = [
  "drivers",
  "laps",
  "position",
  "intervals",
  "race_control",
  "weather",
  "pit",
  "stints",
  "overtakes",
] as const;

export type CaptureEndpoint = (typeof CAPTURE_ENDPOINTS)[number];

export interface CaptureResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text?(): Promise<string>;
}

export type CaptureTransport = (
  url: string,
  init: { signal?: AbortSignal; headers?: Record<string, string> },
) => Promise<CaptureResponse>;

export interface CaptureClientOptions {
  baseUrl?: string;
  cacheDir: string;
  transport?: CaptureTransport;
  sleep?: (milliseconds: number) => Promise<void>;
  now?: () => number;
  minIntervalMs?: number;
  maxRetries?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
  timeoutMs?: number;
  refresh?: boolean;
  onProgress?: (message: string) => void;
  userAgent?: string;
}

export interface CaptureResult {
  sessionKey: number;
  rawDir: string;
  capturedAt: string;
  requested: number;
  cached: number;
  endpoints: Record<string, number>;
}

export class CaptureError extends Error {
  status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "CaptureError";
    this.status = status;
  }
}

const DEFAULT_BASE_URL = "https://api.openf1.org/v1";
const DEFAULT_MIN_INTERVAL_MS = 350;
const DEFAULT_MAX_RETRIES = 5;
const DEFAULT_RETRY_BASE_MS = 1_000;
const DEFAULT_RETRY_MAX_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 60_000;

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function defaultTransport(
  url: string,
  init: { signal?: AbortSignal; headers?: Record<string, string> },
): Promise<CaptureResponse> {
  return fetch(url, init);
}

export class OpenF1Capture {
  readonly baseUrl: string;
  readonly cacheDir: string;
  readonly minIntervalMs: number;
  readonly maxRetries: number;
  readonly retryBaseMs: number;
  readonly retryMaxMs: number;
  readonly timeoutMs: number;
  readonly refresh: boolean;
  readonly userAgent: string;
  private readonly transport: CaptureTransport;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly now: () => number;
  private readonly onProgress: (message: string) => void;
  private requestCount = 0;

  constructor(options: CaptureClientOptions) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.cacheDir = options.cacheDir;
    this.minIntervalMs = options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryBaseMs = options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
    this.retryMaxMs = options.retryMaxMs ?? DEFAULT_RETRY_MAX_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.refresh = options.refresh ?? false;
    this.userAgent =
      options.userAgent ?? "f1-race-reasoner-capture/0.1 (academic race pack build)";
    this.transport = options.transport ?? defaultTransport;
    this.sleep = options.sleep ?? defaultSleep;
    this.now = options.now ?? (() => Date.now());
    this.onProgress = options.onProgress ?? (() => {});
  }

  async captureSession(sessionKey: number): Promise<CaptureResult> {
    if (!Number.isInteger(sessionKey) || sessionKey <= 0) {
      throw new CaptureError(`Invalid OpenF1 session key: ${String(sessionKey)}`);
    }
    const rawDir = join(this.cacheDir, String(sessionKey));
    await mkdir(rawDir, { recursive: true });

    const metaPath = join(rawDir, "meta.json");
    const existingMeta = this.refresh ? null : await readJsonRecord(metaPath);
    const capturedAt =
      typeof existingMeta?.capturedAt === "string"
        ? existingMeta.capturedAt
        : new Date(this.now()).toISOString();
    const endpoints: Record<string, number> = {};
    let requested = 0;
    let cached = 0;

    const fetchCached = async (
      filename: string,
      label: string,
      apiEndpoint: string,
      params: Record<string, string | number>,
      cacheable = true,
    ): Promise<Record<string, unknown>[]> => {
      const path = join(rawDir, filename);
      if (cacheable && !this.refresh) {
        const cachedRows = await readCachedArray(path, true);
        if (cachedRows !== null) {
          endpoints[label] = cachedRows.length;
          cached += 1;
          this.onProgress(`cached ${label} (${cachedRows.length} rows) -> ${path}`);
          return cachedRows;
        }
      }
      requested += 1;
      const rows = await this.fetchEndpoint(apiEndpoint, params);
      await writeJsonAtomic(path, rows);
      endpoints[label] = rows.length;
      this.onProgress(`captured ${label} (${rows.length} rows) -> ${path}`);
      return rows;
    };

    const sessionRows = await fetchCached(
      "session.json",
      "sessions",
      "sessions",
      { session_key: sessionKey },
    );
    const session = sessionRows[0];
    if (!session) {
      throw new CaptureError(
        `OpenF1 returned no session for session_key=${sessionKey}`,
      );
    }
    const year = typeof session.year === "number" ? session.year : null;
    if (year !== null) {
      await fetchCached("calendar.json", "calendar", "sessions", { year });
    }

    const drivers = await fetchCached(
      "drivers.json",
      "drivers",
      "drivers",
      { session_key: sessionKey },
    );
    for (const endpoint of CAPTURE_ENDPOINTS) {
      if (endpoint === "drivers") {
        continue;
      }
      await fetchCached(
        `${endpoint}.json`,
        endpoint,
        endpoint,
        { session_key: sessionKey },
      );
    }

    const driverNumbers = [
      ...new Set(
        drivers
          .map((driver) => Number(driver.driver_number))
          .filter((number) => Number.isInteger(number) && number > 0),
      ),
    ].sort((left, right) => left - right);

    for (const driverNumber of driverNumbers) {
      await fetchCached(
        `location_${driverNumber}.json`,
        `location_${driverNumber}`,
        "location",
        { session_key: sessionKey, driver_number: driverNumber },
      );
    }

    const meta = {
      sessionKey,
      baseUrl: this.baseUrl,
      capturedAt,
      userAgent: this.userAgent,
      endpoints,
    };
    await writeJsonAtomic(metaPath, meta);

    return {
      sessionKey,
      rawDir,
      capturedAt,
      requested,
      cached,
      endpoints,
    };
  }

  private async fetchEndpoint(
    endpoint: string,
    params: Record<string, string | number>,
  ): Promise<Record<string, unknown>[]> {
    const url = new URL(`${this.baseUrl}/${endpoint}`);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, String(value));
    }

    let lastError: CaptureError | null = null;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      await this.pace();
      try {
        const response = await this.transport(url.toString(), {
          headers: {
            Accept: "application/json",
            "User-Agent": this.userAgent,
          },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (response.ok) {
          const payload = await response.json();
          if (!Array.isArray(payload)) {
            throw new CaptureError(
              `OpenF1 ${endpoint} returned a non-list payload for ${url.toString()}`,
            );
          }
          return payload.filter(
            (record): record is Record<string, unknown> =>
              typeof record === "object" &&
              record !== null &&
              !Array.isArray(record),
          );
        }
        const retryable = response.status === 429 || response.status >= 500;
        if (!retryable) {
          const body = await safeResponseText(response);
          throw new CaptureError(
            `OpenF1 ${endpoint} request failed with HTTP ${response.status} for ${url.toString()}${body ? `: ${body}` : ""}`,
            response.status,
          );
        }
        lastError = new CaptureError(
          `OpenF1 ${endpoint} request failed with HTTP ${response.status} for ${url.toString()}`,
          response.status,
        );
        if (attempt >= this.maxRetries) {
          throw lastError;
        }
        const retryAfter = parseRetryAfter(
          response.headers.get("retry-after"),
          this.now(),
        );
        const backoff = Math.min(
          this.retryMaxMs,
          this.retryBaseMs * 2 ** attempt,
        );
        const delay = retryAfter ?? backoff;
        this.onProgress(
          `retrying ${endpoint} after HTTP ${response.status} in ${Math.round(delay)}ms (attempt ${attempt + 1}/${this.maxRetries})`,
        );
        await this.sleep(delay);
      } catch (error) {
        if (
          error instanceof CaptureError &&
          error.status !== null &&
          error.status !== 429 &&
          error.status < 500
        ) {
          throw error;
        }
        lastError =
          error instanceof CaptureError
            ? error
            : new CaptureError(
                `OpenF1 ${endpoint} request failed for ${url.toString()}: ${errorMessage(error)}`,
              );
        if (attempt >= this.maxRetries) {
          throw lastError;
        }
        const backoff = Math.min(
          this.retryMaxMs,
          this.retryBaseMs * 2 ** attempt,
        );
        this.onProgress(
          `retrying ${endpoint} after ${errorMessage(error)} in ${Math.round(backoff)}ms (attempt ${attempt + 1}/${this.maxRetries})`,
        );
        await this.sleep(backoff);
      }
    }
    throw lastError ?? new CaptureError(`OpenF1 ${endpoint} request failed`);
  }

  private async pace(): Promise<void> {
    if (this.requestCount > 0 && this.minIntervalMs > 0) {
      await this.sleep(this.minIntervalMs);
    }
    this.requestCount += 1;
  }
}

export async function captureSession(
  options: CaptureClientOptions & { sessionKey: number },
): Promise<CaptureResult> {
  const client = new OpenF1Capture(options);
  return client.captureSession(options.sessionKey);
}

export function parseRetryAfter(
  header: string | null,
  nowMs: number,
): number | null {
  if (header === null || header.trim() === "") {
    return null;
  }
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const date = Date.parse(header);
  if (Number.isFinite(date)) {
    return Math.max(0, date - nowMs);
  }
  return null;
}

export async function readCachedArray(
  path: string,
  missingOkay = true,
): Promise<Record<string, unknown>[] | null> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (error) {
    if (isMissingFile(error) && missingOkay) {
      return null;
    }
    throw error;
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch (error) {
    throw new CaptureError(
      `Cached capture file is not valid JSON: ${path}: ${errorMessage(error)}`,
    );
  }
  if (!Array.isArray(payload)) {
    throw new CaptureError(
      `Cached capture file must contain a JSON array: ${path}`,
    );
  }
  return payload.filter(
    (record): record is Record<string, unknown> =>
      typeof record === "object" && record !== null && !Array.isArray(record),
  );
}

export async function readRawSessionRows(
  rawDir: string,
  name: string,
): Promise<Record<string, unknown>[]> {
  return (await readCachedArray(join(rawDir, name))) ?? [];
}

export async function readRawMeta(
  rawDir: string,
): Promise<Record<string, unknown> | null> {
  return readJsonRecord(join(rawDir, "meta.json"));
}

export async function writeJsonAtomic(
  path: string,
  value: unknown,
): Promise<void> {
  const temporary = `${path}.tmp-${process.pid}`;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, path);
}

async function readJsonRecord(
  path: string,
): Promise<Record<string, unknown> | null> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (error) {
    if (isMissingFile(error)) {
      return null;
    }
    throw error;
  }
  const payload: unknown = JSON.parse(raw);
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return null;
  }
  return payload as Record<string, unknown>;
}

async function safeResponseText(response: CaptureResponse): Promise<string> {
  try {
    const text = await response.text?.();
    return typeof text === "string" ? text.slice(0, 200) : "";
  } catch {
    return "";
  }
}

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
