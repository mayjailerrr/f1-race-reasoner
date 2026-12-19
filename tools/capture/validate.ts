import { packChecksum } from "./canonical.ts";

export type ValidationRule =
  | "P1"
  | "P2"
  | "P3"
  | "P4"
  | "P5"
  | "P6"
  | "P7"
  | "P8"
  | "P9"
  | "P10"
  | "P11"
  | "P12"
  | "P13";

export interface ValidationIssue {
  rule: ValidationRule;
  path: string;
  message: string;
}

export interface ValidationResult {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

const SOURCES = new Set(["openf1", "jolpica", "fastf1", "synthetic"]);
const TRACK_SOURCES = new Set(["real", "derived", "synthetic"]);
const HEX_64 = /^[0-9a-f]{64}$/;
const TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function validatePack(value: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const add = (
    rule: ValidationRule,
    path: string,
    message: string,
  ): void => {
    errors.push({ rule, path, message });
  };
  const warn = (
    rule: ValidationRule,
    path: string,
    message: string,
  ): void => {
    warnings.push({ rule, path, message });
  };

  if (!isRecord(value)) {
    add("P1", "$", "Pack must be a JSON object");
    return { errors, warnings };
  }
  if (value.schemaVersion !== 2) {
    add("P1", "schemaVersion", "schemaVersion must be 2");
  }
  checkFiniteNumbers(value, "$", add);

  const provenance = recordOrNull(value.provenance);
  const source =
    provenance && typeof provenance.source === "string"
      ? provenance.source
      : null;
  if (!provenance) {
    add("P2", "provenance", "provenance must be an object");
  } else {
    for (const field of [
      "source",
      "sourceUrl",
      "capturedAt",
      "license",
      "sha256",
    ]) {
      if (!isNonEmptyString(provenance[field])) {
        add(
          "P2",
          `provenance.${field}`,
          `provenance.${field} must be a non-empty string`,
        );
      }
    }
    if (source !== null && !SOURCES.has(source)) {
      add(
        "P2",
        "provenance.source",
        `provenance.source must be one of ${[...SOURCES].join(", ")}`,
      );
    }
    if (
      isNonEmptyString(provenance.capturedAt) &&
      timestampValue(provenance.capturedAt) === null
    ) {
      add(
        "P2",
        "provenance.capturedAt",
        "provenance.capturedAt must be an ISO 8601 timestamp",
      );
    }
    if (
      isNonEmptyString(provenance.sha256) &&
      !HEX_64.test(provenance.sha256)
    ) {
      add(
        "P2",
        "provenance.sha256",
        "provenance.sha256 must be 64 lowercase hexadecimal characters",
      );
    }
  }
  if (isNonEmptyString(provenance?.sha256) && HEX_64.test(provenance.sha256)) {
    const expected = packChecksum(value);
    if (expected !== provenance.sha256) {
      add(
        "P3",
        "provenance.sha256",
        `checksum mismatch: expected ${expected}, found ${provenance.sha256}`,
      );
    }
  }

  const session = recordOrNull(value.session);
  let sessionKey: number | null = null;
  let trackSource: string | null = null;
  if (!session) {
    add("P4", "session", "session must be an object");
  } else {
    sessionKey = positiveIntOrNull(session.session_key);
    if (sessionKey === null) {
      add("P4", "session.session_key", "session.session_key must be a positive integer");
    }
    if (!isNonEmptyString(session.date_start)) {
      add("P4", "session.date_start", "session.date_start must be a non-empty string");
    } else if (timestampValue(session.date_start) === null) {
      add("P4", "session.date_start", "session.date_start must be a valid timestamp");
    }
    if (session.date_end !== null && session.date_end !== undefined) {
      const end = timestampValue(session.date_end);
      const start = timestampValue(session.date_start);
      if (end === null) {
        add("P4", "session.date_end", "session.date_end must be null or a valid timestamp");
      } else if (start !== null && end < start) {
        add("P4", "session.date_end", "session.date_end must not be earlier than date_start");
      }
    }
    trackSource = typeof session.track_source === "string" ? session.track_source : null;
    if (trackSource === null || !TRACK_SOURCES.has(trackSource)) {
      add(
        "P4",
        "session.track_source",
        `session.track_source must be one of ${[...TRACK_SOURCES].join(", ")}`,
      );
    }
    if (source !== null && source !== "synthetic") {
      const required = [
        "meeting_key",
        "year",
        "round",
        "session_type",
        "country_name",
        "location",
        "circuit_short_name",
      ];
      for (const field of required) {
        if (session[field] === null || session[field] === undefined || session[field] === "") {
          add(
            "P4",
            `session.${field}`,
            `session.${field} is required for a real race pack`,
          );
        }
      }
      if (session.year !== null && session.year !== undefined && !Number.isInteger(session.year)) {
        add("P4", "session.year", "session.year must be an integer");
      }
      if (
        session.round !== null &&
        session.round !== undefined &&
        (typeof session.round !== "number" ||
          !Number.isInteger(session.round) ||
          session.round < 1)
      ) {
        add("P4", "session.round", "session.round must be a positive integer");
      }
    }
  }

  const drivers = arrayOrEmpty(value.drivers);
  if (!Array.isArray(value.drivers)) {
    add("P5", "drivers", "drivers must be an array");
  }
  const driverNumbers = new Set<number>();
  drivers.forEach((driver, index) => {
    const path = `drivers[${index}]`;
    if (!isRecord(driver)) {
      add("P5", path, "driver must be an object");
      return;
    }
    const driverNumber = positiveIntOrNull(driver.driver_number);
    if (driverNumber === null) {
      add("P5", `${path}.driver_number`, "driver_number must be a positive integer");
      return;
    }
    if (driverNumbers.has(driverNumber)) {
      add("P5", `${path}.driver_number`, `duplicate driver_number ${driverNumber}`);
    }
    driverNumbers.add(driverNumber);
  });
  if (source !== null && source !== "synthetic" && drivers.length !== 20) {
    warn(
      "P5",
      "drivers",
      `real race pack has ${drivers.length} drivers instead of the expected 20`,
    );
  }

  const laps = arrayOrEmpty(value.laps);
  if (!Array.isArray(value.laps)) {
    add("P6", "laps", "laps must be an array");
  }
  const lapKeys = new Set<string>();
  const lapsByDriver = new Map<number, Array<{ lap: number; start: string; path: string }>>();
  laps.forEach((lap, index) => {
    const path = `laps[${index}]`;
    if (!isRecord(lap)) {
      add("P6", path, "lap must be an object");
      return;
    }
    const driverNumber = positiveIntOrNull(lap.driver_number);
    const lapNumber = positiveIntOrNull(lap.lap_number);
    if (driverNumber === null) {
      add("P6", `${path}.driver_number`, "driver_number must be a positive integer");
    }
    if (lapNumber === null) {
      add("P6", `${path}.lap_number`, "lap_number must be a positive integer");
    }
    if (!isNonEmptyString(lap.date_start)) {
      add("P6", `${path}.date_start`, "date_start must be a non-empty string");
    } else if (timestampValue(lap.date_start) === null) {
      add("P6", `${path}.date_start`, "date_start must be a valid timestamp");
    }
    if (lap.lap_duration !== null && lap.lap_duration !== undefined) {
      if (
        typeof lap.lap_duration !== "number" ||
        !Number.isFinite(lap.lap_duration) ||
        lap.lap_duration <= 0
      ) {
        add(
          "P6",
          `${path}.lap_duration`,
          "lap_duration must be null or a positive finite number",
        );
      }
    }
    if (driverNumber !== null && lapNumber !== null) {
      const key = `${driverNumber}:${lapNumber}`;
      if (lapKeys.has(key)) {
        add("P6", `${path}.lap_number`, `duplicate lap ${driverNumber}/${lapNumber}`);
      }
      lapKeys.add(key);
      if (isNonEmptyString(lap.date_start)) {
        const entries = lapsByDriver.get(driverNumber) ?? [];
        entries.push({ lap: lapNumber, start: lap.date_start, path });
        lapsByDriver.set(driverNumber, entries);
      }
    }
  });
  for (const [driverNumber, entries] of lapsByDriver) {
    entries.sort((left, right) => left.lap - right.lap);
    let previousStart: number | null = null;
    entries.forEach((entry, index) => {
      if (entry.lap !== index + 1) {
        add(
          "P6",
          entry.path,
          `lap numbers for driver ${driverNumber} must be contiguous from 1`,
        );
      }
      const start = timestampValue(entry.start);
      if (start !== null && previousStart !== null && start < previousStart) {
        add(
          "P6",
          `${entry.path}.date_start`,
          `lap starts for driver ${driverNumber} must be non-decreasing`,
        );
      }
      if (start !== null) {
        previousStart = start;
      }
    });
  }

  const stints = arrayOrEmpty(value.stints);
  if (!Array.isArray(value.stints)) {
    add("P7", "stints", "stints must be an array");
  }
  const stintsByDriver = new Map<
    number,
    Array<{ start: number; end: number; path: string }>
  >();
  stints.forEach((stint, index) => {
    const path = `stints[${index}]`;
    if (!isRecord(stint)) {
      add("P7", path, "stint must be an object");
      return;
    }
    const driverNumber = positiveIntOrNull(stint.driver_number);
    const start = positiveIntOrNull(stint.lap_start);
    const end = positiveIntOrNull(stint.lap_end);
    if (driverNumber === null) {
      add("P7", `${path}.driver_number`, "driver_number must be a positive integer");
    }
    if (start === null) {
      add("P7", `${path}.lap_start`, "lap_start must be a positive integer");
    }
    if (end === null) {
      add("P7", `${path}.lap_end`, "lap_end must be a positive integer");
    }
    if (start !== null && end !== null && start > end) {
      add("P7", path, "lap_start must not be greater than lap_end");
    }
    if (!isNonEmptyString(stint.compound)) {
      add("P7", `${path}.compound`, "compound must be a non-empty string");
    }
    if (start !== null && !lapKeys.has(`${driverNumber}:${start}`)) {
      add(
        "P7",
        `${path}.lap_start`,
        `lap_start ${start} has no matching lap for driver ${driverNumber}`,
      );
    }
    if (driverNumber !== null && start !== null && end !== null && start <= end) {
      const entries = stintsByDriver.get(driverNumber) ?? [];
      entries.push({ start, end, path });
      stintsByDriver.set(driverNumber, entries);
    }
  });
  for (const [driverNumber, entries] of stintsByDriver) {
    entries.sort((left, right) => left.start - right.start);
    let previous: { start: number; end: number; path: string } | null = null;
    for (const entry of entries) {
      if (previous && entry.start <= previous.end) {
        add(
          "P7",
          entry.path,
          `stints for driver ${driverNumber} overlap (${previous.start}-${previous.end} and ${entry.start}-${entry.end})`,
        );
      }
      previous = entry;
    }
  }

  const positions = arrayOrEmpty(value.positions);
  if (!Array.isArray(value.positions)) {
    add("P8", "positions", "positions must be an array");
  }
  const positionKeys = new Set<string>();
  positions.forEach((position, index) => {
    const path = `positions[${index}]`;
    if (!isRecord(position)) {
      add("P8", path, "position must be an object");
      return;
    }
    const date = isNonEmptyString(position.date)
      ? timestampValue(position.date)
      : null;
    if (date === null) {
      add("P8", `${path}.date`, "date must be a valid timestamp");
    }
    const driverNumber = positiveIntOrNull(position.driver_number);
    if (driverNumber === null) {
      add("P8", `${path}.driver_number`, "driver_number must be a positive integer");
    } else if (!driverNumbers.has(driverNumber)) {
      add("P8", `${path}.driver_number`, `driver ${driverNumber} is not in drivers`);
    }
    const place = positiveIntOrNull(position.position);
    if (place === null) {
      add("P8", `${path}.position`, "position must be a positive integer");
    }
    if (date !== null && driverNumber !== null) {
      const key = `${driverNumber}:${date}`;
      if (positionKeys.has(key)) {
        add("P8", path, `duplicate position sample for driver ${driverNumber}`);
      }
      positionKeys.add(key);
    }
  });

  const progress = arrayOrEmpty(value.progress);
  if (value.progress !== undefined && !Array.isArray(value.progress)) {
    add("P9", "progress", "progress must be an array");
  }
  const progressDates = new Map<number, number>();
  progress.forEach((sample, index) => {
    const path = `progress[${index}]`;
    if (!isRecord(sample)) {
      add("P9", path, "progress sample must be an object");
      return;
    }
    const driverNumber = positiveIntOrNull(sample.driver_number);
    if (driverNumber === null) {
      add("P9", `${path}.driver_number`, "driver_number must be a positive integer");
    } else if (!driverNumbers.has(driverNumber)) {
      add("P9", `${path}.driver_number`, `driver ${driverNumber} is not in drivers`);
    }
    const lapNumber = positiveIntOrNull(sample.lap_number);
    if (lapNumber === null) {
      add("P9", `${path}.lap_number`, "lap_number must be a positive integer");
    }
    if (
      typeof sample.p !== "number" ||
      !Number.isFinite(sample.p) ||
      sample.p < 0 ||
      sample.p > 1
    ) {
      add("P9", `${path}.p`, "p must be a finite number between 0 and 1");
    }
    const date = isNonEmptyString(sample.date)
      ? timestampValue(sample.date)
      : null;
    if (date === null) {
      add("P9", `${path}.date`, "date must be a valid timestamp");
    } else if (driverNumber !== null) {
      const previous = progressDates.get(driverNumber);
      if (previous !== undefined && date < previous) {
        add(
          "P9",
          `${path}.date`,
          `progress samples for driver ${driverNumber} must be non-decreasing in time`,
        );
      }
      progressDates.set(driverNumber, date);
    }
  });

  if (value.track !== undefined) {
    validateTrack(value.track, trackSource, add);
  }

  const weather = arrayOrEmpty(value.weather);
  if (value.weather !== undefined && !Array.isArray(value.weather)) {
    add("P11", "weather", "weather must be an array");
  }
  let previousWeather: number | null = null;
  weather.forEach((row, index) => {
    const path = `weather[${index}]`;
    if (!isRecord(row)) {
      add("P11", path, "weather row must be an object");
      return;
    }
    const date = isNonEmptyString(row.date) ? timestampValue(row.date) : null;
    if (date === null) {
      add("P11", `${path}.date`, "date must be a valid timestamp");
    } else {
      if (previousWeather !== null && date < previousWeather) {
        add("P11", `${path}.date`, "weather dates must be non-decreasing");
      }
      previousWeather = date;
    }
    for (const field of [
      "air_temp",
      "track_temp",
      "humidity",
      "wind_speed",
      "wind_direction",
    ]) {
      if (!finiteWhenPresent(row[field])) {
        add("P11", `${path}.${field}`, `${field} must be finite when present`);
      }
    }
    if (row.rainfall !== null && row.rainfall !== undefined) {
      if (row.rainfall !== 0 && row.rainfall !== 1) {
        add("P11", `${path}.rainfall`, "rainfall must be 0 or 1");
      }
    }
    if (
      typeof row.humidity === "number" &&
      Number.isFinite(row.humidity) &&
      (row.humidity < 0 || row.humidity > 100)
    ) {
      add("P11", `${path}.humidity`, "humidity must be between 0 and 100");
    }
  });

  const intervals = arrayOrEmpty(value.intervals);
  if (value.intervals !== undefined && !Array.isArray(value.intervals)) {
    add("P11", "intervals", "intervals must be an array");
  }
  let previousInterval: number | null = null;
  intervals.forEach((row, index) => {
    const path = `intervals[${index}]`;
    if (!isRecord(row)) {
      add("P11", path, "interval row must be an object");
      return;
    }
    const date = isNonEmptyString(row.date) ? timestampValue(row.date) : null;
    if (date === null) {
      add("P11", `${path}.date`, "date must be a valid timestamp");
    } else {
      if (previousInterval !== null && date < previousInterval) {
        add("P11", `${path}.date`, "interval dates must be non-decreasing");
      }
      previousInterval = date;
    }
    for (const field of ["gap_to_leader", "interval"]) {
      if (!finiteWhenPresent(row[field])) {
        add("P11", `${path}.${field}`, `${field} must be finite when present`);
      }
    }
  });

  const raceControl = arrayOrEmpty(value.race_control);
  if (!Array.isArray(value.race_control)) {
    add("P12", "race_control", "race_control must be an array");
  }
  raceControl.forEach((event, index) => {
    const path = `race_control[${index}]`;
    if (!isRecord(event)) {
      add("P12", path, "race control row must be an object");
      return;
    }
    if (!isNonEmptyString(event.date) || timestampValue(event.date) === null) {
      add("P12", `${path}.date`, "date must be a valid timestamp");
    }
    if (!isNonEmptyString(event.message)) {
      add("P12", `${path}.message`, "message must be a non-empty string");
    }
    const driverNumber = intOrNull(event.driver_number);
    if (driverNumber !== null && !driverNumbers.has(driverNumber)) {
      add("P12", `${path}.driver_number`, `driver ${driverNumber} is not in drivers`);
    }
  });

  const childArrays = [
    ["drivers", drivers],
    ["laps", laps],
    ["positions", positions],
    ["stints", stints],
    ["race_control", raceControl],
    ["weather", weather],
    ["intervals", intervals],
    ["progress", progress],
  ] as const;
  for (const [name, rows] of childArrays) {
    rows.forEach((row, index) => {
      if (!isRecord(row)) {
        return;
      }
      if (sessionKey !== null && row.session_key !== undefined && row.session_key !== null) {
        if (intOrNull(row.session_key) !== sessionKey) {
          add(
            "P13",
            `${name}[${index}].session_key`,
            `session_key must match session.session_key ${sessionKey}`,
          );
        }
      }
      if (name !== "drivers") {
        const driverNumber = intOrNull(row.driver_number);
        if (driverNumber !== null && !driverNumbers.has(driverNumber)) {
          add(
            "P13",
            `${name}[${index}].driver_number`,
            `driver ${driverNumber} is not in drivers`,
          );
        }
      }
    });
  }

  return { errors, warnings };
}

function validateTrack(
  value: unknown,
  trackSource: string | null,
  add: (rule: ValidationRule, path: string, message: string) => void,
): void {
  if (!isRecord(value)) {
    add("P10", "track", "track must be an object");
    return;
  }
  if (typeof value.source !== "string" || !TRACK_SOURCES.has(value.source)) {
    add("P10", "track.source", "track.source must be real, derived, or synthetic");
  } else if (trackSource !== null && value.source !== trackSource) {
    add(
      "P10",
      "track.source",
      "track.source must equal session.track_source",
    );
  }
  const viewBox = parseViewBox(value.viewBox);
  if (!viewBox) {
    add("P10", "track.viewBox", "track.viewBox must be four finite numbers with positive size");
    return;
  }
  if (!Array.isArray(value.path)) {
    add("P10", "track.path", "track.path must be an array");
    return;
  }
  if (value.path.length < 3) {
    add("P10", "track.path", "track.path must contain at least three points");
  }
  const points: Array<{ x: number; y: number; path: string }> = [];
  value.path.forEach((point, index) => {
    const path = `track.path[${index}]`;
    if (!isRecord(point) || !isFiniteNumber(point.x) || !isFiniteNumber(point.y)) {
      add("P10", path, "track point must have finite x and y");
      return;
    }
    const inside =
      point.x >= viewBox.minX - 1e-6 &&
      point.x <= viewBox.minX + viewBox.width + 1e-6 &&
      point.y >= viewBox.minY - 1e-6 &&
      point.y <= viewBox.minY + viewBox.height + 1e-6;
    if (!inside) {
      add("P10", path, "track point must lie inside the viewBox");
    }
    points.push({ x: point.x, y: point.y, path });
  });
  if (points.length >= 2) {
    const first = points[0]!;
    const last = points[points.length - 1]!;
    if (Math.hypot(first.x - last.x, first.y - last.y) > 1e-6) {
      add("P10", "track.path", "track.path must be closed");
    }
  }
  const distinct = new Set(
    points.map((point) => `${point.x.toFixed(6)}:${point.y.toFixed(6)}`),
  );
  if (distinct.size < 3) {
    add("P10", "track.path", "track.path must contain at least three distinct points");
  }
}

function checkFiniteNumbers(
  value: unknown,
  path: string,
  add: (rule: ValidationRule, path: string, message: string) => void,
): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      add("P1", path, "numbers must be finite");
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      checkFiniteNumbers(item, `${path}[${index}]`, add),
    );
    return;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      checkFiniteNumbers(child, `${path}.${key}`, add);
    }
  }
}

function parseViewBox(
  value: unknown,
): { minX: number; minY: number; width: number; height: number } | null {
  if (typeof value !== "string") {
    return null;
  }
  const parts = value.trim().split(/\s+/).map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }
  const [minX, minY, width, height] = parts as [number, number, number, number];
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { minX, minY, width, height };
}

function recordOrNull(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function arrayOrEmpty(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function finiteWhenPresent(value: unknown): boolean {
  return value === null || value === undefined || isFiniteNumber(value);
}

function positiveIntOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function intOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function timestampValue(value: unknown): number | null {
  if (typeof value !== "string" || !TIMESTAMP.test(value)) {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}
