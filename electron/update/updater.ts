import path from "node:path";
import { gunzipSync } from "node:zlib";
import { errorText } from "../../src/shared/errors";
import { newer, type Release, type ReleaseFile, type UpdateState } from "../../src/shared/release";
import { readRelease, sha256 } from "./release";

export const HOME = "https://raw.githubusercontent.com/keroosetup/EkipmanHub/main/docs/guncelleme/";
export type Get = (url: string) => Promise<Response>;
type Files = Pick<typeof import("node:fs/promises"), "mkdir" | "writeFile" | "rename">;
const MAX_APP = 2e8;

export interface UpdaterOptions {
  dir: string;
  version: string;
  base: string;
  home: string;
  /** Denetimlerde kullanılan başka imza anahtarı. */
  key?: string;
  files: Files;
  get: Get;
  say(state: UpdateState): void;
}
/**
 * Yeni sürümü denetler ve arkada indirir. Çalışan dosyalara dokunmaz: yeni sürüm yanına konur,
 * bir sonraki açılışta başlatıcı onu seçer.
 */
export class Updater {
  private now: UpdateState = { state: "idle" };
  private latest: Release | null = null;
  private running: Promise<UpdateState> | null = null;
  /** Kurulum dosyası iniyor. */
  private fetching = false;
  constructor(private readonly o: UpdaterOptions) {}
  get state(): UpdateState {
    return this.now;
  }
  private say(state: UpdateState): UpdateState {
    this.now = state;
    this.o.say(state);
    return state;
  }
  /** Haber verilmiş yeni sürüm: yarım saatte bir yapılan denetim ekrandaki uyarıyı silmez. */
  private get found(): boolean {
    return this.now.state === "ready" || this.now.state === "setup";
  }
  check(): Promise<UpdateState> {
    if (this.fetching) return Promise.resolve(this.now);
    this.running ??= this.look().finally(() => {
      this.running = null;
    });
    return this.running;
  }
  private async look(): Promise<UpdateState> {
    if (!this.found) this.say({ state: "checking" });
    try {
      return await this.fetchNew();
    } catch (e) {
      console.error("Güncelleme:", errorText(e));
      return this.found ? this.now : this.say({ state: "error" });
    }
  }
  private async fetchNew(): Promise<UpdateState> {
    const { o } = this;
    const r = await o.get(`${o.home}surum.json?t=${Date.now()}`);
    if (!r.ok) throw new Error(`surum.json ${r.status}`);
    const text = await r.text();
    const release = readRelease(text, o.key);
    if (!release) throw new Error("imza geçersiz");
    if (!newer(release.version, o.version)) return this.now.state === "ready" ? this.now : this.say({ state: "latest" });
    this.latest = release;
    if (this.found && this.now.version === release.version) return this.now;
    const about = { version: release.version, notes: release.notes };
    // Motor da değiştiyse küçük dosya yetmez; kurulum dosyası kullanıcı isteyince iner.
    if (release.base !== o.base) return this.say({ state: "setup", ...about });
    const packed = await this.download(release.app, (percent) => this.say({ state: "loading", percent, ...about }));
    const app = gunzipSync(packed, { maxOutputLength: MAX_APP });
    if (sha256(app) !== release.inner) throw new Error("dosya bozuk");
    const file = path.join(o.dir, `app-${release.version}.asar`);
    await o.files.mkdir(o.dir, { recursive: true });
    await o.files.writeFile(`${file}.inen`, app);
    await o.files.rename(`${file}.inen`, file);
    await o.files.writeFile(path.join(o.dir, "surum.json"), text);
    return this.say({ state: "ready", ...about });
  }
  private async download(file: ReleaseFile, onPercent: (percent: number) => void): Promise<Buffer> {
    const r = await this.o.get(this.o.home + file.file);
    if (!r.ok || !r.body) throw new Error("indirilemedi");
    const parts: Uint8Array[] = [];
    let got = 0;
    let shown = -1;
    for await (const part of r.body as unknown as AsyncIterable<Uint8Array>) {
      got += part.length;
      if (got > file.size) throw new Error("boyut tutmuyor");
      parts.push(part);
      const percent = Math.floor((got / file.size) * 100);
      if (percent !== shown) onPercent(percent);
      shown = percent;
    }
    const whole = Buffer.concat(parts);
    if (whole.length !== file.size || sha256(whole) !== file.sha256) throw new Error("dosya bozuk");
    return whole;
  }
  /** Motor değişikliğinde kurulum dosyasını indirir ve yolunu verir. */
  async setup(): Promise<string | null> {
    if (!this.latest || this.fetching) return null;
    const { version, notes, setup } = this.latest;
    this.fetching = true;
    try {
      const bytes = await this.download(setup, (percent) => this.say({ state: "loading", percent, version, notes }));
      const file = path.join(this.o.dir, `EkipmanHub-${version}.exe`);
      await this.o.files.mkdir(this.o.dir, { recursive: true });
      await this.o.files.writeFile(file, bytes);
      this.say({ state: "setup", version, notes });
      return file;
    } catch (e) {
      console.error("Kurulum dosyası:", errorText(e));
      this.say({ state: "error" });
      return null;
    } finally {
      this.fetching = false;
    }
  }
}
