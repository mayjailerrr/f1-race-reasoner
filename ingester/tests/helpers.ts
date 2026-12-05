import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

import type { Logger } from "../src/types";

export const FIXTURES = join(process.cwd(), "fixtures");

export const silentLogger: Logger = {
  info(): void {},
  error(): void {},
};

export function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "ingester-"));
}

export function removeTempDir(path: string): void {
  rmSync(path, { recursive: true, force: true });
}

export function countRows(db: DatabaseSync, table: string): number {
  const quoted = table === "position" ? `"position"` : table;
  const row = db
    .prepare(`SELECT COUNT(*) AS value FROM ${quoted}`)
    .get() as { value: number };
  return Number(row.value);
}
