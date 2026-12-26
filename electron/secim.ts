import path from "node:path";
import { newer } from "../src/core/release";
import { readRelease, sha } from "./release";
/** Açılacak sürümü seçer. İki kez açılamayan sürüm bir daha denenmez, kurulu sürüme dönülür. */
export function pickApp(fs: Pick<typeof import("node:fs"), "readFileSync" | "writeFileSync" | "readdirSync" | "rmSync">, dir: string, built: string, base: string, key?: string): { version: string; file: string } | null {
  try {
    const r = readRelease(fs.readFileSync(path.join(dir, "surum.json"), "utf8"), key), keep = r && newer(r.version, built) ? `app-${r.version}.asar` : "";
    for (const f of fs.readdirSync(dir)) if (/^(app-.*\.asar(\.inen)?|EkipmanHub-.*\.exe)$/.test(f) && f !== keep) try { fs.rmSync(path.join(dir, f), { force: true }); } catch { /* sonraki açılışta silinir */ }
    if (!r || !keep || r.base !== base) return null;
    const file = path.join(dir, keep); if (sha(fs.readFileSync(file)) !== r.inner) return null;
    const mark = path.join(dir, "deneme.json"); let tries = 0; try { const m = JSON.parse(fs.readFileSync(mark, "utf8")); if (m.version === r.version) tries = Number(m.tries) || 0; } catch { /* ilk deneme */ }
    if (tries >= 2) return null;
    fs.writeFileSync(mark, JSON.stringify({ version: r.version, tries: tries + 1 })); return { version: r.version, file };
  } catch { return null; }
}
