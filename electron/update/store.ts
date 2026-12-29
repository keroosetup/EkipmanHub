import { spawn as run, type ChildProcess, type SpawnOptions } from "node:child_process";
import { isDict, parseJson } from "../../src/shared/parse";
import { newer, type UpdateState } from "../../src/shared/release";
import { isVersion } from "./release";
import { HOME, type Get } from "./updater";

/** Uygulamanın Store sayfasını Microsoft Store programında açar. */
export const STORE = "ms-windows-store://pdp/?productid=9MX7LP1DQH7T";

/** yok: yeni sürüm yok, var: yeni sürüm var, tamam: kuruldu. */
export type StoreAnswer = "yok" | "var" | "tamam" | "vazgecti" | "hata";
const ANSWERS: readonly StoreAnswer[] = ["yok", "var", "tamam", "vazgecti", "hata"];
type Spawn = (file: string, args: string[], options: SpawnOptions) => ChildProcess;
interface AskOptions {
  onPercent?: ((percent: number) => void) | undefined;
  /** Bu sürede (ms) bitmeyen yardımcı kapatılır. Verilmezse beklenir. */
  limit?: number | undefined;
  spawn?: Spawn;
}
/**
 * Store sürümündeki yardımcı program (native/magaza.c): yeni sürümü Windows'a sorar, kurulumu da Windows'a yaptırır.
 * Çalışmazsa "hata" döner.
 */
export function askStore(file: string, args: string[], { onPercent, limit, spawn = run }: AskOptions = {}): Promise<StoreAnswer> {
  return new Promise((resolve) => {
    let rest = "";
    let last: StoreAnswer = "hata";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = (answer: StoreAnswer): void => {
      clearTimeout(timer);
      resolve(answer);
    };
    const read = (line: string): void => {
      const percent = /^yuzde (\d{1,3})$/.exec(line)?.[1];
      if (percent) onPercent?.(Math.min(100, Number(percent)));
      else last = ANSWERS.find((a) => a === line) ?? last;
    };
    try {
      const child = spawn(file, args, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
      if (limit) {
        timer = setTimeout(() => {
          child.kill();
          end("hata");
        }, limit);
      }
      child.stdout?.on("data", (part: Buffer) => {
        const lines = (rest + String(part)).split(/\r?\n/);
        rest = lines.pop() ?? "";
        lines.forEach(read);
      });
      child.on("error", () => end("hata"));
      child.on("close", () => {
        read(rest.trim());
        end(last);
      });
    } catch {
      end("hata");
    }
  });
}

/** Store'da onaylanmış son sürüm, yayın klasöründeki küçük dosyadan öğrenilir. */
export async function checkStore(version: string, get: Get): Promise<UpdateState> {
  try {
    const r = await get(`${HOME}store.json?t=${Date.now()}`);
    if (!r.ok) return { state: "error" };
    const file = parseJson(await r.text());
    if (!isDict(file) || !isVersion(file.version)) return { state: "error" };
    return newer(file.version, version) ? { state: "store", version: file.version } : { state: "latest" };
  } catch {
    return { state: "error" };
  }
}
export interface StoreOptions {
  version: string;
  get: Get;
  ask(args: string[], options?: Pick<AskOptions, "onPercent" | "limit">): Promise<StoreAnswer>;
  /** Uygulama penceresinin numarası: Windows onay penceresini bunun üstünde açar. */
  window(): string | null;
  open(): Promise<void>;
  say(state: UpdateState): void;
}
const CHECK_LIMIT = 60_000;
/** Store sürümünün güncelleyicisi: önce Windows'a sorar, kurulumu Windows'a yaptırır. Yardımcı çalışmazsa Store sayfasını açar. */
export class StoreUpdater {
  private now: UpdateState = { state: "idle" };
  private busy = false;
  constructor(private readonly o: StoreOptions) {}
  get state(): UpdateState {
    return this.now;
  }
  private say(state: UpdateState): UpdateState {
    this.now = state;
    this.o.say(state);
    return state;
  }
  async check(): Promise<UpdateState> {
    if (this.busy) return this.now;
    const [answer, page] = await Promise.all([this.o.ask(["bak"], { limit: CHECK_LIMIT }), checkStore(this.o.version, this.o.get)]);
    if (this.busy) return this.now;
    if (answer === "var") return this.say({ state: "store", ...(page.version ? { version: page.version } : {}) });
    return this.say(answer === "yok" ? { state: "latest" } : page);
  }
  async apply(): Promise<void> {
    if (this.busy || this.now.state !== "store") return;
    const about = this.now.version ? { version: this.now.version } : {};
    const window = this.o.window();
    if (!window) {
      await this.o.open();
      return;
    }
    this.busy = true;
    this.say({ state: "loading", percent: 0, ...about });
    const answer = await this.o.ask(["kur", window], { onPercent: (percent) => this.say({ state: "loading", percent, ...about }) });
    this.busy = false;
    if (answer === "tamam" || answer === "yok") {
      this.say({ state: "latest" });
      return;
    }
    this.say({ state: "store", ...about });
    if (answer !== "vazgecti") await this.o.open();
  }
}
