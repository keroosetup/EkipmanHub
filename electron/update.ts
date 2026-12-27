import path from "node:path";
import { gunzipSync } from "node:zlib";
import { newer, type Release, type UpdateState } from "../src/core/release";
import { readRelease, sha } from "./release";
import type { StoreAnswer } from "./magaza";

type Files = Pick<typeof import("node:fs/promises"), "mkdir" | "writeFile" | "rename">;
type Get = (url: string) => Promise<Response>;
export const HOME = "https://raw.githubusercontent.com/keroosetup/EkipmanHub/main/docs/guncelleme/";
/** Uygulamanın Store sayfasını Microsoft Store programında açar. */
export const STORE = "ms-windows-store://pdp/?productid=9MX7LP1DQH7T";
/** Store'dan kurulan sürüm dosya indirmez: Store'da onaylanmış yeni sürüm varsa haber verir, kurulumu Store yapar. */
export async function checkStore(version: string, get: Get): Promise<UpdateState> {
  try {
    const r = await get(`${HOME}store.json?t=${Date.now()}`); if (!r.ok) throw new Error("ulaşılamadı"); const v = JSON.parse(await r.text())?.version;
    if (typeof v !== "string" || !/^\d+\.\d+\.\d+$/.test(v)) throw new Error("geçersiz"); return newer(v, version) ? { state: "store", version: v } : { state: "latest" };
  } catch { return { state: "error" }; }
}
/** Store sürümünün güncelleyicisi: önce Windows'a sorar, kurulumu uygulamanın içinden Windows'a yaptırır. Yardımcı çalışmazsa Store sayfasını açar. */
export function createStore(o: { version: string; get: Get; ask: (args: string[], onPart?: (percent: number) => void, wait?: number) => Promise<StoreAnswer>; window: () => string | null; open: () => Promise<void>; say: (s: UpdateState) => void }) {
  let now: UpdateState = { state: "idle" }, busy = false; const say = (s: UpdateState) => { now = s; o.say(s); return s; };
  return {
    state: () => now,
    async check(): Promise<UpdateState> {
      if (busy) return now; const [a, page] = await Promise.all([o.ask(["bak"], undefined, 60_000), checkStore(o.version, o.get)]); if (busy) return now;
      return say(a === "var" ? { state: "store", version: page.version } : a === "yok" ? { state: "latest" } : page);
    },
    async apply(): Promise<void> {
      const id = o.window(), { version } = now; if (busy || now.state !== "store") return; if (!id) return o.open();
      busy = true; say({ state: "loading", percent: 0, version });
      const a = await o.ask(["kur", id], (percent) => say({ state: "loading", percent, version })); busy = false;
      if (a === "tamam" || a === "yok") say({ state: "latest" }); else { say({ state: "store", version }); if (a !== "vazgecti") await o.open(); }
    },
  };
}
/** Yeni sürümü denetler ve arkada indirir. Çalışan dosyalara dokunmaz: yeni sürüm yanına konur, bir sonraki açılışta baslat.ts onu seçer. */
export function createUpdater(o: { dir: string; version: string; base: string; home: string; key?: string; files: Files; get: Get; say: (s: UpdateState) => void }) {
  let now: UpdateState = { state: "idle" }, latest: Release | null = null, running: Promise<UpdateState> | null = null, fetching = false;
  const say = (s: UpdateState) => { now = s; o.say(s); return s; };
  /** Haber verilmiş yeni sürüm: yarım saatte bir yapılan denetim ekrandaki uyarıyı silmez. */
  const found = () => now.state === "ready" || now.state === "setup";
  const load = async (f: Release["app"], onPart: (percent: number) => void): Promise<Buffer> => {
    const r = await o.get(o.home + f.file); if (!r.ok || !r.body) throw new Error("indirilemedi");
    const parts: Uint8Array[] = []; let got = 0, last = -1;
    for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) { got += p.length; if (got > f.size) throw new Error("boyut tutmuyor"); parts.push(p); const n = Math.floor((got / f.size) * 100); if (n !== last) onPart((last = n)); }
    const b = Buffer.concat(parts); if (b.length !== f.size || sha(b) !== f.sha256) throw new Error("dosya bozuk"); return b;
  };
  const job = async (): Promise<UpdateState> => {
    if (!found()) say({ state: "checking" });
    try {
      const r = await o.get(`${o.home}surum.json?t=${Date.now()}`); if (!r.ok) throw new Error("ulaşılamadı");
      const text = await r.text(), rel = readRelease(text, o.key); if (!rel) throw new Error("imza geçersiz");
      if (!newer(rel.version, o.version)) return now.state === "ready" ? now : say({ state: "latest" });
      if (found() && now.version === rel.version) { latest = rel; return now; }
      latest = rel; const info = { version: rel.version, notes: rel.notes };
      // Motor da değiştiyse küçük dosya yetmez; kurulum dosyası kullanıcı isteyince iner.
      if (rel.base !== o.base) return say({ state: "setup", ...info });
      const packed = await load(rel.app, (percent) => say({ state: "loading", percent, ...info })), app = gunzipSync(packed, { maxOutputLength: 2e8 }), file = path.join(o.dir, `app-${rel.version}.asar`);
      if (sha(app) !== rel.inner) throw new Error("dosya bozuk");
      await o.files.mkdir(o.dir, { recursive: true }); await o.files.writeFile(`${file}.inen`, app); await o.files.rename(`${file}.inen`, file);
      await o.files.writeFile(path.join(o.dir, "surum.json"), text);
      return say({ state: "ready", ...info });
    } catch { return found() ? now : say({ state: "error" }); }
  };
  return {
    state: () => now,
    check: () => (fetching ? Promise.resolve(now) : running ??= job().finally(() => { running = null; })),
    /** Motor değişikliğinde kurulum dosyasını indirir ve yolunu verir. */
    async setup(): Promise<string | null> {
      if (!latest || fetching) return null; const { version, notes } = latest; fetching = true;
      try { const b = await load(latest.setup, (percent) => say({ state: "loading", percent, version, notes })), file = path.join(o.dir, `EkipmanHub-${version}.exe`); await o.files.mkdir(o.dir, { recursive: true }); await o.files.writeFile(file, b); say({ state: "setup", version, notes }); return file; } catch { say({ state: "error" }); return null; } finally { fetching = false; }
    },
  };
}
