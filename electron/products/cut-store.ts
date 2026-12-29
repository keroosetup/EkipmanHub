import { mkdir, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { isDict, parseJson } from "../../src/shared/parse";
import { shortHash } from "./images";

/* Arka planı silinmiş görseller. Büyük olanlar "b-", liste için küçük olanlar "k-" ile başlar. */
const FOLDER = "hazir4";
/** Önceki yöntemlerle hazırlananlar. */
const OLD_FOLDERS = ["hazir", "hazir2", "hazir3"];
const MAX_FILES = 6000;
const AT_START = 24;
const MAX_LENGTH = 2e7;
const isData = (x: unknown): x is string => typeof x === "string" && x.startsWith("data:image/");
const fileOf = (dir: string, key: string): string => path.join(dir, FOLDER, `${key.startsWith("1400:") ? "b" : "k"}-${shortHash(key)}`);
async function read(file: string): Promise<{ key: string; data: string } | null> {
  const x = parseJson(await readFile(file, "utf8"));
  return isDict(x) && typeof x.key === "string" && isData(x.data) ? { key: x.key, data: x.data } : null;
}
/** Dosyanın tarihi son kullanıldığı ana çekilir; en eskiler silinir. */
async function touch(file: string): Promise<void> {
  const now = new Date();
  await utimes(file, now, now).catch(() => undefined);
}
/** Son kullanılan büyük görseller: ana sayfa ilk karede dolu gelsin. */
export async function loadCuts(dir: string): Promise<Record<string, string>> {
  for (const old of OLD_FOLDERS) void rm(path.join(dir, old), { recursive: true, force: true }).catch(() => undefined);
  const at = path.join(dir, FOLDER);
  const names = await readdir(at).catch(() => []);
  const dated = await Promise.all(names.map(async (name) => ({ name, time: await stat(path.join(at, name)).then((s) => s.mtimeMs).catch(() => 0) })));
  const files = dated.sort((a, b) => b.time - a.time);
  for (const { name } of files.slice(MAX_FILES)) void rm(path.join(at, name), { force: true }).catch(() => undefined);
  const recent = files.filter((f) => f.name.startsWith("b-")).slice(0, AT_START);
  const cuts = await Promise.all(recent.map(({ name }) => read(path.join(at, name)).catch(() => null)));
  return Object.fromEntries(cuts.flatMap((c) => (c ? [[c.key, c.data]] : [])));
}
export async function getCut(dir: string, key: string): Promise<string | null> {
  const file = fileOf(dir, key);
  const cut = await read(file).catch(() => null);
  if (cut?.key !== key) return null;
  void touch(file);
  return cut.data;
}
/** data verilmezse yalnızca "yeni kullanıldı" diye işaretler. */
export async function saveCut(dir: string, key: string, data?: string): Promise<void> {
  const file = fileOf(dir, key);
  if (data === undefined) {
    await touch(file);
    return;
  }
  if (!isData(data) || data.length >= MAX_LENGTH) return;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ key, data }));
}
