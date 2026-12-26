import { createHash, createPublicKey, verify } from "node:crypto";
import type { Release } from "../src/core/release";
/** Yalnızca bu anahtarın eşiyle imzalanan sürüm kurulur. */
export const KEY = "MCowBQYDK2VwAyEAXSP1kPKFFqnnL9ZqQGh1Tz4YVyzIAcTkyryD1EFgwnk=";
export const sha = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");
const file = (f: unknown): boolean => { const x = f as Release["app"]; return !!x && typeof x.file === "string" && /^[\w.-]+$/.test(x.file) && /^[0-9a-f]{64}$/.test(x.sha256) && Number.isInteger(x.size) && x.size > 0 && x.size < 3e8; };
/** İmza tutmuyorsa veya biçim bozuksa null. */
export function readRelease(text: string, key = KEY): Release | null {
  try {
    const { data, sig } = JSON.parse(text) as { data: string; sig: string }, raw = Buffer.from(data, "base64");
    if (!verify(null, raw, createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" }), Buffer.from(sig, "base64"))) return null;
    const r = JSON.parse(raw.toString("utf8")) as Release;
    return /^\d+\.\d+\.\d+$/.test(r.version) && typeof r.base === "string" && Array.isArray(r.notes) && /^[0-9a-f]{64}$/.test(r.inner) && file(r.app) && file(r.setup) ? r : null;
  } catch { return null; }
}
