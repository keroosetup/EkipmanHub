import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { MicLevel, OpenApp } from "../../src/shared/api";
import { basicLine, parseBasic, type BasicKey, type BasicState } from "../../src/shared/basic";
import { errorText } from "../../src/shared/errors";
import { tx } from "../../src/shared/i18n";
import { asNumber, asText, isDict, parseJson } from "../../src/shared/parse";
import { FAILED, HelperPipe, powershell, type Launch } from "./pipe";

const encode = (s: string): string => Buffer.from(s, "utf8").toString("base64");
const decode = (s: string | undefined): string => Buffer.from(s ?? "", "base64").toString("utf8");

/* ---- Yardımcının cevapları ---- */
export interface Endpoint {
  id: string;
  name: string;
  isDefault: boolean;
}
/** "ok|<id>;<ad>;1|…" */
function rows(line: string): string[][] {
  const [state, ...list] = line.split("|");
  return state === "ok" ? list.map((x) => x.split(";")) : [];
}
export const parseList = (line: string): Endpoint[] => rows(line).map(([id, name, isDefault]) => ({ id: decode(id), name: decode(name), isDefault: isDefault === "1" }));
export function parseMic(line: string): MicLevel | null {
  const m = /^(\d{1,3});([01])$/.exec(line.trim());
  return m ? { volume: Math.min(100, Number(m[1])), muted: m[2] === "1" } : null;
}
export function parseFront(line: string): string | null {
  const m = /^ok;(\S+)$/.exec(line.trim());
  return m ? decode(m[1]) : null;
}
export const parseApps = (line: string): OpenApp[] =>
  rows(line)
    .map(([app, title]) => ({ app: decode(app), title: decode(title) }))
    .filter((x) => x.app);

/** Sesin geçici olarak uğrayacağı çıkış: kulaklığın kendisi olamaz; ekran çıkışları monitör kapanınca kaybolduğu için sona kalır. */
export function pickCarrier(list: readonly Endpoint[], headset: string): Endpoint | null {
  const rank = ({ name }: Endpoint): number => {
    if (/bluetooth|hands-free|airpods|buds/i.test(name)) return 3;
    if (/hdmi|displayport|nvidia|amd|intel.*display|monit/i.test(name)) return 2;
    return /realtek|high definition|hoparl|speaker/i.test(name) ? 0 : 1;
  };
  return list.filter((e) => e.id !== headset).sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/* ---- Yarım kalan değişikliklerin kaydı: bilgisayar aniden kapanırsa açılışta geri alınır ---- */
interface Route {
  via: string;
  vol: number;
  mute: string;
  home: string;
}
interface Undo {
  route?: Route;
  gate?: { name: string; volume: number };
}
function parseUndo(text: string | null): Undo {
  const x = parseJson(text);
  if (!isDict(x)) return {};
  const { route, gate } = x;
  const undo: Undo = {};
  if (isDict(route)) {
    const via = asText(route.via);
    const vol = asNumber(route.vol);
    const home = asText(route.home);
    if (via !== undefined && vol !== undefined && home !== undefined) undo.route = { via, vol, mute: route.mute === "1" ? "1" : "0", home };
  }
  if (isDict(gate)) {
    const name = asText(gate.name);
    const volume = asNumber(gate.volume);
    if (name !== undefined && volume !== undefined) undo.gate = { name, volume };
  }
  return undo;
}
const MAX_CUT = 40;
const clampVolume = (v: number): number => Math.max(0, Math.min(100, Math.round(v)));

/** Ses yolunun durumu. moved: kullanıcı başka çıkış seçti veya kulaklık çıktı; lost: yolu kuran yardımcı kapandı. */
export type Sync = "ok" | "moved" | "lost";

/** Windows'un ses, mikrofon, klavye ve mouse ayarları. Bütün iş yardımcı programa yaptırılır. */
export class WindowsHelper {
  private readonly pipe: HelperPipe;
  private readonly file: string;
  /** Son bakışta Windows'ta çalan ve kulaklığın çıkışından geçen sesin düzeyi, 0-1. */
  peak = 0;
  reach = 0;
  constructor(
    private readonly dir: string,
    launch: Launch = powershell(dir),
  ) {
    this.pipe = new HelperPipe(launch);
    this.file = path.join(dir, "ses-geri-al.json");
  }
  private readonly ask = (command: string): Promise<string> => this.pipe.ask(command);

  /** Kayıt bellekte tutulur, diske sırayla yazılır: çıkışta ses modu ve mikrofon aynı anda kapanırken biri ötekinin yazdığını silmesin. */
  private record: Promise<Undo> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private undo(): Promise<Undo> {
    this.record ??= readFile(this.file, "utf8").then(parseUndo, () => ({}));
    return this.record;
  }
  private remember(change: { [K in keyof Undo]: Undo[K] | null }): Promise<void> {
    const next = this.undo().then((old): Undo => Object.fromEntries(Object.entries({ ...old, ...change }).filter(([, v]) => v != null)));
    this.record = next;
    this.saving = this.saving.then(async () => this.write(await next)).catch((e: unknown) => console.error("Ses kaydı", errorText(e)));
    return this.saving;
  }
  private async write(record: Undo): Promise<void> {
    if (!Object.keys(record).length) {
      await rm(this.file, { force: true });
      return;
    }
    await mkdir(this.dir, { recursive: true });
    await writeFile(this.file, JSON.stringify(record));
  }

  /** Öndeki pencerenin program adı. Programın kendisine dokunulmaz. */
  front = async (): Promise<string | null> => parseFront(await this.ask("front"));
  apps = async (): Promise<OpenApp[]> => parseApps(await this.ask("apps"));
  /** Windows'un klavye ve mouse ayarları; ad verilirse önce yazar, sonra hepsini geri okur. */
  async basic(key?: BasicKey, value?: number): Promise<BasicState | null> {
    const line = basicLine(key, value);
    return line ? parseBasic(await this.ask(line)) : null;
  }
  private outputs = async (): Promise<Endpoint[]> => parseList(await this.ask("list|0"));

  async mic(name: string, change: Partial<MicLevel> = {}): Promise<MicLevel | null> {
    if (!name) return null;
    const volume = Number.isFinite(change.volume) ? String(clampVolume(change.volume ?? 0)) : "";
    const mute = change.muted === undefined ? "" : change.muted ? "1" : "0";
    const now = parseMic(await this.ask(`mic|${encode(name)}|${volume}|${mute}`));
    // Yardımcı, düzeyi okurken kısıklığı kaldırır; konuşma yoksa mikrofon yeniden kısılır.
    if (this.gated?.name === name && this.cutting) await this.ask(`cut|${this.cutting}`);
    // Gürültü engelleme açıkken düzey değiştirildiyse geri dönülecek düzey de budur.
    if (now && volume && (await this.undo()).gate?.name === name) await this.remember({ gate: { name, volume: now.volume } });
    return now;
  }

  /** Bu işi yapan yardımcı hâlâ çalışıyor mu? */
  private knows = (session: number): boolean => session !== 0 && session === this.pipe.session;
  /** Ses yolunu kuran yardımcı. */
  private routedBy = 0;
  /** Windows sesini geçici çıkışa alır. Sorun yoksa null, varsa kullanıcıya gösterilecek cümle döner. */
  async route(headset: string): Promise<string | null> {
    // Önceki mod kapatılmadan kalmışsa önce Windows eski haline döner; yoksa geçici çıkış asıl çıkış sanılırdı.
    if ((await this.undo()).route) await this.unroute();
    const list = await this.outputs();
    const head = list.find((e) => e.name === headset);
    const now = list.find((e) => e.isDefault);
    if (!list.length) return tx("Windows ses ayarlarına ulaşılamadı.");
    if (!head) return tx("Bu kulaklık Windows ses listesinde görünmüyor. Çıkarıp yeniden tak.");
    const carrier = pickCarrier(list, head.id);
    if (!carrier) return tx("Ses modları için bilgisayarda kulaklıktan başka bir ses çıkışı daha açık olmalı (hoparlör girişi veya monitör sesi). Windows ses ayarlarından birini etkinleştir.");
    // Mod kapanınca dönülecek çıkış; Windows zaten geçici çıkıştaysa kulaklığa dönülür.
    const home = now && now.id !== carrier.id ? now.id : head.id;
    const m = /^ok;(\d+);([01])$/.exec(await this.ask(`route|${encode(carrier.id)}|${encode(head.id)}|${encode(home)}`));
    if (!m) return tx("Windows ses çıkışını değiştirmeye izin vermedi.");
    this.routedBy = this.pipe.session;
    await this.remember({ route: { via: carrier.id, vol: Number(m[1]), mute: m[2] ?? "0", home } });
    return null;
  }
  /** Kulaklığın sesini Windows'un ses düğmeleriyle eşler. */
  async sync(): Promise<Sync> {
    const answer = this.knows(this.routedBy) ? await this.ask("sync") : FAILED;
    const m = /^ok(?:;([\d.]+)(?:;([\d.]+))?)?$/.exec(answer);
    this.peak = Number(m?.[1] ?? 0);
    this.reach = Number(m?.[2] ?? 0);
    if (m) return "ok";
    return answer === FAILED ? "lost" : "moved";
  }
  /** restore: Windows'un varsayılan çıkışı da eski haline döner (kullanıcı başka çıkış seçtiyse dokunulmaz). */
  async unroute(restore = true): Promise<void> {
    const { route } = await this.undo();
    const answer = this.knows(this.routedBy) ? await this.ask(`unroute|${restore ? 1 : 0}`) : FAILED;
    this.routedBy = 0;
    // Yolu kuran yardımcı kapandıysa değişiklik kayıttan geri alınır; yoksa bilgisayar sessiz kalırdı.
    if (answer === FAILED && route && !(await this.fix(route))) return;
    await this.remember({ route: null });
  }
  private async fix(r: Route): Promise<boolean> {
    return (await this.ask(`fix|${encode(r.via)}|${r.vol}|${r.mute}|${encode(r.home)}`)) !== FAILED;
  }

  /** Mikrofon, kısılmadan önceki düzeyine döner. Takılı değilse false: kayıt durur, mikrofon geri gelince yapılır. */
  private async restoreMic({ name, volume }: { name: string; volume: number }): Promise<boolean> {
    const now = await this.mic(name);
    if (!now) return false;
    return now.volume === volume || !!(await this.mic(name, { volume }));
  }
  /** Kısılıp açılan mikrofon, onu tutan yardımcı ve şu anki kısıklık (dB). */
  private gated: { name: string; by: number } | null = null;
  private cutting = 0;
  /** Gürültü engelleme bu mikrofonu kısıp açacak. */
  async gate(name: string): Promise<boolean> {
    this.gated = null;
    this.cutting = 0;
    // Mikrofon kısıkken çıkarıldıysa Windows onu kısık hatırlar: asıl düzeyi kayıttan gelir.
    const { gate: left } = await this.undo();
    if (left?.name === name) await this.restoreMic(left);
    const now = await this.mic(name);
    if (!now) return false;
    await this.remember({ gate: { name, volume: now.volume } });
    if (!(await this.ask(`gate|${encode(name)}`)).startsWith("ok")) return false;
    this.gated = { name, by: this.pipe.session };
    return true;
  }
  /** Mikrofonu tutan yardımcı kapandıysa düzey kayıttan geri gelir ve engelleme yeni yardımcıyla sürer. */
  private renewing: Promise<boolean> | null = null;
  private async renew(): Promise<void> {
    if (!this.renewing && this.gated && !this.knows(this.gated.by)) {
      this.renewing = this.gate(this.gated.name).finally(() => {
        this.renewing = null;
      });
    }
    await this.renewing;
  }
  /** Mikrofonu kısar; gerçekte kaç dB kısıldığını döndürür. */
  async cut(db: number): Promise<number | null> {
    const cutting = Math.max(0, Math.min(MAX_CUT, Number(db) || 0));
    await this.renew();
    this.cutting = cutting;
    const m = /^ok;([\d.]+)$/.exec(await this.ask(`cut|${cutting}`));
    return m ? Number(m[1]) : null;
  }
  async ungate(): Promise<void> {
    await this.renewing;
    this.gated = null;
    this.cutting = 0;
    if (this.pipe.open) await this.ask("ungate");
    const { gate } = await this.undo();
    if (gate && (await this.restoreMic(gate))) await this.remember({ gate: null });
  }

  /** Bilgisayar bir önceki seferde aniden kapandıysa yarım kalan değişiklikleri geri alır. */
  async repair(): Promise<void> {
    const { route, gate } = await this.undo();
    if (!route && !gate) return;
    // Yardımcı açılamadıysa kayıt durur, bir sonraki açılışta yeniden denenir.
    if ((await this.ask("list|0")) === FAILED) return;
    if (route && (await this.fix(route))) await this.remember({ route: null });
    if (gate && (await this.restoreMic(gate))) await this.remember({ gate: null });
  }
}
