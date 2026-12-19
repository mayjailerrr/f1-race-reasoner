export interface RawPoint {
  x: number;
  y: number;
}

export interface RawLocationRow {
  driver_number: number;
  date: string;
  x: number;
  y: number;
}

export interface RawLapRow {
  driver_number: number;
  lap_number: number;
  date_start: string;
  lap_duration: number | null;
  is_pit_out_lap?: boolean | null;
}

export interface PointTransform {
  minX: number;
  minY: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface DerivedTrack {
  viewBox: string;
  path: RawPoint[];
  sourceLap: {
    driver_number: number;
    lap_number: number;
    lap_duration: number;
  };
  transform: PointTransform;
}

export interface DeriveTrackOptions {
  width?: number;
  height?: number;
  padding?: number;
  medianWindow?: number;
  simplifyEpsilon?: number;
  minLapSamples?: number;
}

export interface DeriveProgressOptions {
  sampleIntervalMs?: number;
  precision?: number;
  transform?: PointTransform;
}

export interface ProgressRow {
  driver_number: number;
  date: string;
  lap_number: number;
  p: number;
}

export class DeriveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeriveError";
  }
}

export function medianFilterClosed(
  points: readonly RawPoint[],
  window = 5,
): RawPoint[] {
  const unique = stripClosingPoint(points);
  if (unique.length <= 2 || window <= 1) {
    return unique.map((point) => ({ ...point }));
  }
  const radius = Math.floor(window / 2);
  const result: RawPoint[] = [];
  for (let index = 0; index < unique.length; index += 1) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let offset = -radius; offset <= radius; offset += 1) {
      const sample = unique[(index + offset + unique.length * 4) % unique.length]!;
      xs.push(sample.x);
      ys.push(sample.y);
    }
    result.push({ x: median(xs), y: median(ys) });
  }
  return result;
}

export function rdpSimplify(
  points: readonly RawPoint[],
  epsilon: number,
): RawPoint[] {
  if (points.length <= 2) {
    return points.map((point) => ({ ...point }));
  }
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    if (end <= start + 1) {
      continue;
    }
    let maxDistance = -1;
    let maxIndex = -1;
    for (let index = start + 1; index < end; index += 1) {
      const distance = pointSegmentDistance(
        points[index]!,
        points[start]!,
        points[end]!,
      );
      if (distance > maxDistance) {
        maxDistance = distance;
        maxIndex = index;
      }
    }
    if (maxDistance > epsilon && maxIndex > start) {
      keep[maxIndex] = true;
      stack.push([start, maxIndex], [maxIndex, end]);
    }
  }
  return points
    .filter((_, index) => keep[index])
    .map((point) => ({ ...point }));
}

export function simplifyClosedLoop(
  points: readonly RawPoint[],
  epsilon: number,
): RawPoint[] {
  const unique = stripClosingPoint(points);
  if (unique.length <= 3) {
    return closeLoop(unique);
  }
  const anchor = unique[0]!;
  let farthestIndex = 1;
  let farthestDistance = -1;
  for (let index = 1; index < unique.length; index += 1) {
    const distance = Math.hypot(
      unique[index]!.x - anchor.x,
      unique[index]!.y - anchor.y,
    );
    if (distance > farthestDistance) {
      farthestDistance = distance;
      farthestIndex = index;
    }
  }
  const firstHalf = rdpSimplify(unique.slice(0, farthestIndex + 1), epsilon);
  const secondHalf = rdpSimplify(
    [...unique.slice(farthestIndex), anchor],
    epsilon,
  );
  return closeLoop([...firstHalf, ...secondHalf.slice(1, -1)]);
}

export function normalizeGeometry(
  points: readonly RawPoint[],
  options: {
    width?: number;
    height?: number;
    padding?: number;
  } = {},
): { viewBox: string; path: RawPoint[]; transform: PointTransform } {
  const unique = stripClosingPoint(points);
  if (unique.length < 3 || distinctPointCount(unique) < 3) {
    throw new DeriveError("Track geometry needs at least three distinct points");
  }
  const width = options.width ?? 1000;
  const height = options.height ?? 700;
  const padding = options.padding ?? 40;
  if (!(width > padding * 2) || !(height > padding * 2)) {
    throw new DeriveError("Track viewBox is too small for the padding");
  }
  const xs = unique.map((point) => point.x);
  const ys = unique.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  if (spanX <= 0 && spanY <= 0) {
    throw new DeriveError("Track geometry has no extent");
  }
  const scale = Math.min(
    spanX > 0 ? (width - padding * 2) / spanX : Number.POSITIVE_INFINITY,
    spanY > 0 ? (height - padding * 2) / spanY : Number.POSITIVE_INFINITY,
  );
  const drawnWidth = spanX * scale;
  const drawnHeight = spanY * scale;
  const offsetX = (width - drawnWidth) / 2;
  const offsetY = (height - drawnHeight) / 2;
  const transform: PointTransform = { minX, minY, scale, offsetX, offsetY };
  const path = unique.map((point) => ({
    x: round((point.x - minX) * scale + offsetX, 2),
    y: round((point.y - minY) * scale + offsetY, 2),
  }));
  return {
    viewBox: `0 0 ${width} ${height}`,
    path: closeLoop(path),
    transform,
  };
}

export function mapToViewBox(
  point: RawPoint,
  transform: PointTransform,
): RawPoint {
  return {
    x: (point.x - transform.minX) * transform.scale + transform.offsetX,
    y: (point.y - transform.minY) * transform.scale + transform.offsetY,
  };
}

export function closeLoop(points: readonly RawPoint[]): RawPoint[] {
  const deduped = removeConsecutiveDuplicates(points);
  if (deduped.length === 0) {
    return [];
  }
  const first = deduped[0]!;
  const last = deduped[deduped.length - 1]!;
  if (Math.hypot(first.x - last.x, first.y - last.y) > 1e-9) {
    deduped.push({ ...first });
  }
  return deduped;
}

export function findFastestCleanLap(
  laps: readonly RawLapRow[],
  locationsByDriver: ReadonlyMap<number, readonly RawLocationRow[]>,
  options: { minSamples?: number } = {},
): {
  lap: RawLapRow;
  points: RawPoint[];
} {
  const minSamples = options.minSamples ?? 20;
  const candidates = laps
    .filter(
      (lap) =>
        typeof lap.lap_duration === "number" &&
        Number.isFinite(lap.lap_duration) &&
        lap.lap_duration > 0 &&
        lap.is_pit_out_lap !== true &&
        locationsByDriver.has(lap.driver_number),
    )
    .sort((left, right) => {
      const duration = left.lap_duration! - right.lap_duration!;
      if (duration !== 0) {
        return duration;
      }
      return (
        left.driver_number - right.driver_number ||
        left.lap_number - right.lap_number
      );
    });
  for (const lap of candidates) {
    const startMs = Date.parse(lap.date_start);
    if (!Number.isFinite(startMs)) {
      continue;
    }
    const endMs = startMs + lap.lap_duration! * 1000;
    const locations = locationsByDriver.get(lap.driver_number) ?? [];
    const points: RawPoint[] = [];
    for (const location of locations) {
      const timestamp = Date.parse(location.date);
      if (
        !Number.isFinite(timestamp) ||
        timestamp < startMs ||
        timestamp > endMs
      ) {
        continue;
      }
      if (
        !Number.isFinite(location.x) ||
        !Number.isFinite(location.y) ||
        (location.x === 0 && location.y === 0)
      ) {
        continue;
      }
      const previous = points[points.length - 1];
      if (previous && previous.x === location.x && previous.y === location.y) {
        continue;
      }
      points.push({ x: location.x, y: location.y });
    }
    if (points.length >= minSamples && distinctPointCount(points) >= 3) {
      return { lap, points };
    }
  }
  throw new DeriveError(
    "No clean completed lap has enough location samples to derive a track",
  );
}

export function deriveTrack(
  laps: readonly RawLapRow[],
  locationsByDriver: ReadonlyMap<number, readonly RawLocationRow[]>,
  options: DeriveTrackOptions = {},
): DerivedTrack {
  const fastest = findFastestCleanLap(laps, locationsByDriver, {
    minSamples: options.minLapSamples,
  });
  const filtered = medianFilterClosed(
    fastest.points,
    options.medianWindow ?? 5,
  );
  const normalized = normalizeGeometry(filtered, {
    width: options.width,
    height: options.height,
    padding: options.padding,
  });
  const simplified = simplifyClosedLoop(
    normalized.path,
    options.simplifyEpsilon ?? 1.5,
  );
  if (distinctPointCount(stripClosingPoint(simplified)) < 3) {
    throw new DeriveError("Simplified track geometry collapsed below three points");
  }
  return {
    viewBox: normalized.viewBox,
    path: simplified,
    sourceLap: {
      driver_number: fastest.lap.driver_number,
      lap_number: fastest.lap.lap_number,
      lap_duration: fastest.lap.lap_duration!,
    },
    transform: normalized.transform,
  };
}

export function projectOntoPath(
  path: readonly RawPoint[],
  point: RawPoint,
): { p: number; distance: number } {
  if (path.length < 2) {
    return { p: 0, distance: 0 };
  }
  let totalLength = 0;
  const lengths: number[] = [];
  for (let index = 0; index < path.length - 1; index += 1) {
    const length = distanceBetween(path[index]!, path[index + 1]!);
    lengths.push(length);
    totalLength += length;
  }
  if (totalLength === 0) {
    return { p: 0, distance: 0 };
  }
  let travelled = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestP = 0;
  for (let index = 0; index < path.length - 1; index += 1) {
    const start = path[index]!;
    const end = path[index + 1]!;
    const segmentLength = lengths[index]!;
    if (segmentLength === 0) {
      continue;
    }
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((point.x - start.x) * dx + (point.y - start.y) * dy) /
          (segmentLength * segmentLength),
      ),
    );
    const projected = { x: start.x + dx * t, y: start.y + dy * t };
    const distance = distanceBetween(point, projected);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestP = (travelled + segmentLength * t) / totalLength;
    }
    travelled += segmentLength;
  }
  return {
    p: bestP >= 1 ? 0 : Math.max(0, Math.min(1, bestP)),
    distance: bestDistance,
  };
}

export function deriveProgressRows(
  path: readonly RawPoint[],
  laps: readonly RawLapRow[],
  locationsByDriver: ReadonlyMap<number, readonly RawLocationRow[]>,
  options: DeriveProgressOptions = {},
): ProgressRow[] {
  const sampleIntervalMs = options.sampleIntervalMs ?? 5_000;
  const precision = options.precision ?? 4;
  const transform = options.transform;
  const lapsByDriver = new Map<
    number,
    Array<{ lap_number: number; startMs: number; endMs: number }>
  >();
  for (const lap of laps) {
    const startMs = Date.parse(lap.date_start);
    if (!Number.isFinite(startMs)) {
      continue;
    }
    const duration =
      typeof lap.lap_duration === "number" &&
      Number.isFinite(lap.lap_duration) &&
      lap.lap_duration > 0
        ? lap.lap_duration
        : 0;
    const entries = lapsByDriver.get(lap.driver_number) ?? [];
    entries.push({
      lap_number: lap.lap_number,
      startMs,
      endMs:
        duration > 0 ? startMs + duration * 1000 : Number.POSITIVE_INFINITY,
    });
    lapsByDriver.set(lap.driver_number, entries);
  }
  for (const entries of lapsByDriver.values()) {
    entries.sort((left, right) => left.startMs - right.startMs);
  }

  const rows: ProgressRow[] = [];
  for (const driverNumber of [...locationsByDriver.keys()].sort(
    (left, right) => left - right,
  )) {
    const driverLaps = lapsByDriver.get(driverNumber);
    if (!driverLaps || driverLaps.length === 0) {
      continue;
    }
    const locations = [...(locationsByDriver.get(driverNumber) ?? [])].sort(
      (left, right) => Date.parse(left.date) - Date.parse(right.date),
    );
    let lastTakenMs: number | null = null;
    for (const location of locations) {
      const timestamp = Date.parse(location.date);
      if (
        !Number.isFinite(timestamp) ||
        !Number.isFinite(location.x) ||
        !Number.isFinite(location.y) ||
        (location.x === 0 && location.y === 0)
      ) {
        continue;
      }
      const lap = driverLaps.find(
        (entry) => timestamp >= entry.startMs && timestamp <= entry.endMs,
      );
      if (!lap) {
        continue;
      }
      if (lastTakenMs !== null && timestamp - lastTakenMs < sampleIntervalMs) {
        continue;
      }
      lastTakenMs = timestamp;
      const point = transform
        ? mapToViewBox({ x: location.x, y: location.y }, transform)
        : { x: location.x, y: location.y };
      const projection = projectOntoPath(path, point);
      rows.push({
        driver_number: driverNumber,
        date: normalizeUtcTimestamp(location.date) ?? location.date,
        lap_number: lap.lap_number,
        p: Math.max(0, Math.min(1, round(projection.p, precision))),
      });
    }
  }
  return rows.sort((left, right) => {
    const dateOrder = Date.parse(left.date) - Date.parse(right.date);
    if (dateOrder !== 0) {
      return dateOrder;
    }
    return left.driver_number - right.driver_number;
  });
}

export function normalizeUtcTimestamp(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return new Date(parsed).toISOString();
}

function pointSegmentDistance(
  point: RawPoint,
  start: RawPoint,
  end: RawPoint,
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return distanceBetween(point, start);
  }
  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared,
    ),
  );
  return distanceBetween(point, {
    x: start.x + dx * t,
    y: start.y + dy * t,
  });
}

function distanceBetween(left: RawPoint, right: RawPoint): number {
  return Math.hypot(right.x - left.x, right.y - left.y);
}

function stripClosingPoint(points: readonly RawPoint[]): RawPoint[] {
  const copied = points.map((point) => ({ x: point.x, y: point.y }));
  if (copied.length > 1) {
    const first = copied[0]!;
    const last = copied[copied.length - 1]!;
    if (Math.hypot(first.x - last.x, first.y - last.y) <= 1e-9) {
      copied.pop();
    }
  }
  return copied;
}

function removeConsecutiveDuplicates(points: readonly RawPoint[]): RawPoint[] {
  const deduped: RawPoint[] = [];
  for (const point of points) {
    const previous = deduped[deduped.length - 1];
    if (
      previous &&
      Math.abs(previous.x - point.x) <= 1e-9 &&
      Math.abs(previous.y - point.y) <= 1e-9
    ) {
      continue;
    }
    deduped.push({ ...point });
  }
  return deduped;
}

function distinctPointCount(points: readonly RawPoint[]): number {
  const seen = new Set<string>();
  for (const point of points) {
    seen.add(`${point.x.toFixed(6)}:${point.y.toFixed(6)}`);
  }
  return seen.size;
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1]! + sorted[middle]!) / 2;
  }
  return sorted[middle]!;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
