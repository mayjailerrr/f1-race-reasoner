import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

import type { Transport } from "../src/jolpica/client";
import type { Logger } from "../src/types";

export const FIXTURES = join(process.cwd(), "fixtures");
export const JOLPICA_FIXTURES = join(
  process.cwd(),
  "tests",
  "fixtures",
  "jolpica",
);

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

export function jolpicaFixtureTransport(
  fixtureDir: string = JOLPICA_FIXTURES,
): Transport {
  return async (url: string): Promise<unknown> => {
    const pathname = new URL(url).pathname;
    const prefix = "/ergast/f1/";
    if (!pathname.startsWith(prefix)) {
      throw new Error(`unexpected Jolpica fixture URL: ${url}`);
    }
    const relative = pathname.slice(prefix.length);
    return JSON.parse(readFileSync(join(fixtureDir, relative), "utf8"));
  };
}
