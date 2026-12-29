import { createHash, createPublicKey, verify } from "node:crypto";
import { isDict, parseJson } from "../../src/shared/parse";
import type { Release, ReleaseFile } from "../../src/shared/release";

/** Yalnızca bu anahtarın eşiyle imzalanan sürüm kurulur. */
export const KEY = "MCowBQYDK2VwAyEAXSP1kPKFFqnnL9ZqQGh1Tz4YVyzIAcTkyryD1EFgwnk=";
export const sha256 = (data: Uint8Array): string => createHash("sha256").update(data).digest("hex");

const VERSION = /^\d+\.\d+\.\d+$/;
const HASH = /^[0-9a-f]{64}$/;
const FILE_NAME = /^[\w.-]+$/;
const MAX_SIZE = 3e8;
export const isVersion = (v: unknown): v is string => typeof v === "string" && VERSION.test(v);
const isHash = (v: unknown): v is string => typeof v === "string" && HASH.test(v);
const isFile = (f: unknown): f is ReleaseFile =>
  isDict(f) && typeof f.file === "string" && FILE_NAME.test(f.file) && isHash(f.sha256) && typeof f.size === "number" && Number.isInteger(f.size) && f.size > 0 && f.size < MAX_SIZE;
function isRelease(r: unknown): r is Release {
  return isDict(r) && isVersion(r.version) && typeof r.base === "string" && Array.isArray(r.notes) && r.notes.every((n) => typeof n === "string") && isHash(r.inner) && isFile(r.app) && isFile(r.setup);
}
/** İmza tutmuyorsa veya biçim bozuksa null. */
export function readRelease(text: string, key = KEY): Release | null {
  const signed = parseJson(text);
  if (!isDict(signed) || typeof signed.data !== "string" || typeof signed.sig !== "string") return null;
  try {
    const raw = Buffer.from(signed.data, "base64");
    const publicKey = createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" });
    if (!verify(null, raw, publicKey, Buffer.from(signed.sig, "base64"))) return null;
    const release = parseJson(raw.toString("utf8"));
    return isRelease(release) ? release : null;
  } catch {
    return null;
  }
}
