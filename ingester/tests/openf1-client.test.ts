import { describe, expect, it } from "vitest";

import { OpenF1Client } from "../src/openf1/client";
import type { Transport } from "../src/openf1/types";

describe("OpenF1Client", () => {
  it("uses the latest session key", async () => {
    const calls: Array<[string, number]> = [];
    const transport: Transport = async (url, timeout) => {
      calls.push([url, timeout]);
      return [{ session_key: 42 }];
    };
    const client = new OpenF1Client({
      baseUrl: "https://example.test/v1/",
      timeoutMs: 7,
      transport,
    });

    await expect(client.latestSession()).resolves.toEqual({ session_key: 42 });
    expect(calls).toEqual([
      ["https://example.test/v1/sessions?session_key=latest", 7],
    ]);
  });

  it("encodes the since operator", async () => {
    const calls: string[] = [];
    const client = new OpenF1Client({
      baseUrl: "https://example.test/v1",
      transport: async (url) => {
        calls.push(url);
        return [];
      },
    });

    await client.positions(9001, "2024-01-02T13:00:00+00:00");

    expect(calls[0]).toContain(
      "date%3E=2024-01-02T13%3A00%3A00%2B00%3A00",
    );
    expect(calls[0]).toContain("session_key=9001");
  });

  it("scopes car data to one driver", async () => {
    const calls: string[] = [];
    const client = new OpenF1Client({
      baseUrl: "https://example.test/v1",
      transport: async (url) => {
        calls.push(url);
        return [];
      },
    });

    await client.carData(9001, 16);

    expect(calls[0]).toContain("session_key=9001");
    expect(calls[0]).toContain("driver_number=16");
  });

  it("rejects a non-list payload", async () => {
    const client = new OpenF1Client({
      baseUrl: "https://example.test/v1",
      transport: async () => ({ error: "nope" }),
    });

    await expect(client.drivers(9001)).rejects.toThrow("non-list");
  });

  it("drops non-object records", async () => {
    const client = new OpenF1Client({
      baseUrl: "https://example.test/v1",
      transport: async () => [{ driver_number: 1 }, "junk", null],
    });

    await expect(client.drivers(9001)).resolves.toEqual([{ driver_number: 1 }]);
  });
});
