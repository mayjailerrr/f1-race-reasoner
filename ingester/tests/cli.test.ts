import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { main } from "../src/cli";
import {
  FIXTURES,
  countRows,
  makeTempDir,
  removeTempDir,
} from "./helpers";

describe("CLI", () => {
  it("initializes the database", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "cache.db");
    try {
      await expect(main(["init-db", "--db", dbPath], {})).resolves.toBe(0);
      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "session")).toBe(0);
        expect(countRows(db, "compound")).toBe(6);
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("replays fixtures once", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "cache.db");
    try {
      await expect(
        main(["replay", "--fixtures", FIXTURES, "--db", dbPath], {}),
      ).resolves.toBe(0);
      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "session")).toBe(1);
        expect(countRows(db, "driver")).toBe(2);
        expect(countRows(db, "car_data")).toBe(3);
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("runs a replay session from the bundled fixtures", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "replay.db");
    try {
      await expect(
        main(
          [
            "replay-session",
            "--fixture",
            join(process.cwd(), "replay", "fixtures", "replay_2024_monza.json"),
            "--speed",
            "1000",
            "--db",
            dbPath,
          ],
          { INGESTER_LOG_LEVEL: "ERROR" },
        ),
      ).resolves.toBe(0);
      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "session")).toBe(1);
        expect(countRows(db, "driver")).toBe(5);
        expect(countRows(db, "event")).toBe(9);
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("polls fixtures once", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "cache.db");
    try {
      await expect(
        main(
          [
            "poll",
            "--source",
            "fixture",
            "--fixtures",
            FIXTURES,
            "--db",
            dbPath,
            "--once",
          ],
          {},
        ),
      ).resolves.toBe(0);
      const db = new DatabaseSync(dbPath);
      try {
        expect(countRows(db, "lap")).toBe(3);
      } finally {
        db.close();
      }
    } finally {
      removeTempDir(dir);
    }
  });

  it("returns two for invalid configuration", async () => {
    const dir = makeTempDir();
    try {
      await expect(
        main(["init-db", "--db", join(dir, "cache.db")], {
          INGESTER_SOURCE: "tape",
        }),
      ).resolves.toBe(2);
    } finally {
      removeTempDir(dir);
    }
  });

  it("returns one when fixtures are missing", async () => {
    const dir = makeTempDir();
    try {
      await expect(
        main(
          [
            "replay",
            "--fixtures",
            join(dir, "missing"),
            "--db",
            join(dir, "cache.db"),
          ],
          {},
        ),
      ).resolves.toBe(1);
    } finally {
      removeTempDir(dir);
    }
  });

  it("prints help", async () => {
    await expect(main(["--help"], {})).resolves.toBe(0);
  });
});
