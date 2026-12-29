import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isImage } from "./images-from";
import type { Fetch } from "./shop-list";

const MAX_BYTES = 15e6;
const TIME_LIMIT = 20_000;
const BIG = 1400;
const SMALL = 360;
export const shortHash = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 32);

/** Dosyanın gerçekten resim olup olmadığı içeriğinden anlaşılır. */
function imageType(b: Buffer): "png" | "jpeg" | "webp" | "avif" | null {
  if (b[0] === 0x89) return "png";
  if (b[0] === 0xff) return "jpeg";
  if (b.subarray(0, 4).toString() === "RIFF") return "webp";
  return b.subarray(4, 12).toString().startsWith("ftypavi") ? "avif" : null;
}
function toDataUrl(b: Buffer): string | null {
  const type = imageType(b);
  return type ? `data:image/${type};base64,${b.toString("base64")}` : null;
}
/** Mağaza görseli; bir kez iner, sonra diskten gelir. */
export async function loadImage(dir: string, url: string, width: number, get: Fetch): Promise<string | null> {
  if (!isImage(url)) return null;
  const u = new URL(url);
  u.searchParams.set("width", String(width > 500 ? BIG : SMALL));
  const file = path.join(dir, "gorseller", shortHash(u.href));
  const old = await readFile(file).catch(() => null);
  if (old?.length) return toDataUrl(old);
  try {
    const r = await get(u.href, { signal: AbortSignal.timeout(TIME_LIMIT) });
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    const image = bytes.length <= MAX_BYTES ? toDataUrl(bytes) : null;
    if (!image) return null;
    // Saklanamazsa bir sonraki sefer yeniden iner.
    await mkdir(path.dirname(file), { recursive: true })
      .then(() => writeFile(file, bytes))
      .catch(() => undefined);
    return image;
  } catch {
    return null;
  }
}
