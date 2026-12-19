import { createHash } from "node:crypto";

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}

export function sha256Hex(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * The pack checksum covers the pack without its own provenance.sha256 field.
 * Object keys are sorted lexicographically with no insignificant whitespace.
 */
export function packChecksum(pack: Record<string, unknown>): string {
  const copy = structuredClone(pack) as Record<string, unknown>;
  const provenance = copy.provenance;
  if (provenance && typeof provenance === "object" && !Array.isArray(provenance)) {
    const provenanceRecord = provenance as Record<string, unknown>;
    delete provenanceRecord.sha256;
  }
  return sha256Hex(stableStringify(copy));
}
