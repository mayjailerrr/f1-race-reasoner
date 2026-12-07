import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";

import { main } from "../src/cli";
import {
  JOLPICA_FIXTURES,
  countRows,
  makeTempDir,
  removeTempDir,
} from "./helpers";

function fixtureForUrl(url: string): unknown {
  const pathname = new URL(url).pathname;
  const prefix = "/ergast/f1/";
  if (!pathname.startsWith(prefix)) {
    throw new Error(`unexpected URL in test: ${url}`);
  }
  return JSON.parse(
    readFileSync(join(JOLPICA_FIXTURES, pathname.slice(prefix.length)), "utf8"),
  );
}

describe("Jolpica CLI", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("polls Jolpica through the default source and populates the cache", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "cache.db");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        return new Response(JSON.stringify(fixtureForUrl(url)), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    try {
      await expect(
        main(
          ["poll", "--source", "jolpica", "--year", "2024", "--db", dbPath],
          { INGESTER_LOG_LEVEL: "ERROR" },
        ),
      ).resolves.toBe(0);

      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "session")).toBe(3);
        expect(countRows(db, "lap")).toBe(18);
        const latest = db
          .prepare(
            "SELECT session_key, source FROM session ORDER BY date_start DESC LIMIT 1",
          )
          .get() as { session_key: number; source: string };
        expect(latest).toEqual({ session_key: 2024003, source: "jolpica" });
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });
});
