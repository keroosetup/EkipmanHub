import path from "node:path";
import { isDict, parseJson } from "../../src/shared/parse";
import { newer } from "../../src/shared/release";
import { readRelease, sha256 } from "./release";

type Disk = Pick<typeof import("node:fs"), "readFileSync" | "writeFileSync" | "readdirSync" | "rmSync">;
interface Built {
  version: string;
  base: string;
}
export const TRIAL = "deneme.json";
const LEFTOVER = /^(app-.*\.asar(\.inen)?|EkipmanHub-.*\.exe)$/;
const MAX_TRIES = 2;

/** Eski sürümlerin dosyaları temizlenir; kullanımda olan bir sonraki açılışta silinir. */
function sweep(fs: Disk, dir: string, keep: string): void {
  for (const file of fs.readdirSync(dir)) {
    if (!LEFTOVER.test(file) || file === keep) continue;
    try {
      fs.rmSync(path.join(dir, file), { force: true });
    } catch {
      // Dosya kullanımda.
    }
  }
}
function triesOf(fs: Disk, mark: string, version: string): number {
  try {
    const old = parseJson(fs.readFileSync(mark, "utf8"));
    return isDict(old) && old.version === version ? Number(old.tries) || 0 : 0;
  } catch {
    return 0;
  }
}
/**
 * Açılacak sürümü seçer: inmiş, imzası ve özeti tutan, bu motora uyan daha yeni bir sürüm varsa o, yoksa null (kurulu olan).
 * İki kez açılamayan sürüm bir daha denenmez.
 */
export function pickApp(fs: Disk, dir: string, built: Built, key?: string): { version: string; file: string } | null {
  try {
    const release = readRelease(fs.readFileSync(path.join(dir, "surum.json"), "utf8"), key);
    const name = release && newer(release.version, built.version) ? `app-${release.version}.asar` : "";
    sweep(fs, dir, name);
    if (!release || !name || release.base !== built.base) return null;
    const file = path.join(dir, name);
    if (sha256(fs.readFileSync(file)) !== release.inner) return null;
    const mark = path.join(dir, TRIAL);
    const tries = triesOf(fs, mark, release.version);
    if (tries >= MAX_TRIES) return null;
    fs.writeFileSync(mark, JSON.stringify({ version: release.version, tries: tries + 1 }));
    return { version: release.version, file };
  } catch {
    return null;
  }
}
