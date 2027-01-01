import { createSupportedClient, type KeyboardStatus } from "@openmouse/keyboard-protocol/drivers";
import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import { keyId } from "../shared/keys";
import type { KeyboardClient, KeyboardLight, KeyboardState, KeySetting, KeyWrite, Light, Range, RapidTrigger } from "../shared/types";
import { atkConfig, atkState, type AtkLight } from "./atk";
import { keyBridge, type KeyBridge } from "./key-bridges";
import { arrange } from "./key-layout";
import { Library } from "./library";
import { lastWritten, remember, type LastWritten } from "./last-written";
import { lightBridge, type LightBridge } from "./light-bridges";
import { effectNames } from "./light-names";
import { modeLimit, type ModeLimit } from "./mode-limit";
import { VIA_CHANNELS, VIA_LIGHT, viaLight, viaUnhandled, type ViaChannel } from "./via-light";

const SLEEPS = [60, 180, 300, 600, 1800, 65535];
const SAVE_DELAY = 700;
const RAZER = "Razer";
const DEFAULT_TRAVEL: Range = { min: 0.1, max: 3.3, step: 0.05 };
const DEFAULT_TRIGGER: Range = { min: 0.05, max: 2, step: 0.05 };

/** Klavye sürücüsünü uygulamanın arayüzüne çevirir. Hangi yetenek var, klavyenin kendi cevabından anlaşılır. */
export class KeyboardAdapter {
  private lib: Library;
  private readonly isVia: boolean;
  /** Tuş tuş okuyup yazan sürücü (ATK ailesi). */
  private readonly perKey: boolean;
  private readonly limit: ModeLimit;
  private readonly memory: LastWritten;
  private readonly keep: (() => void) | null;
  readonly client: KeyboardClient;
  private matrix: number[][] | null = null;
  private atk: AtkLight | null = null;
  /** undefined: daha bakılmadı. */
  private bridge: KeyBridge | null | undefined;
  private lamp: LightBridge | null = null;
  private refs = new Map<string, number>();
  private channel: ViaChannel | null | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private canSave = true;

  constructor(
    raw: object,
    private readonly shownName?: string,
  ) {
    this.lib = new Library(raw);
    this.isVia = this.lib.has("readSwitchMatrix");
    this.perKey = this.lib.has("readKeyTravel", "readKeyRapidTrigger", "readKeymap");
    this.limit = modeLimit(this.lib.device);
    this.memory = lastWritten(this.lib.device);
    this.keep = remember(raw, this.lib.device);
    this.client = this.build();
  }

  /** Cevap vermeyen bir komut sürücüyü kilitler: bağlantı baştan kurulur. */
  private async reopen(): Promise<void> {
    const device = this.lib.device;
    if (this.lib.has("close")) await this.lib.call("close").catch(() => undefined);
    const next = device ? createSupportedClient(device) : null;
    if (!next) return;
    this.lib = new Library(next);
    if (this.lib.has("open")) await this.lib.call("open");
  }

  private async readKeys(): Promise<Record<string, KeySetting>> {
    if (!this.bridge) return {};
    const slots = await this.bridge.read();
    this.matrix ??= arrange(slots.map((s) => s.usage));
    // Aynı kodu iki tuş taşıyorsa ilki geçerlidir.
    const byUsage = new Map([...slots].reverse().map((s) => [s.usage, s] as const));
    const keys: Record<string, KeySetting> = {};
    this.refs = new Map();
    for (const [r, row] of this.matrix.entries()) {
      for (const [c, usage] of row.entries()) {
        const slot = byUsage.get(usage);
        if (!slot) continue;
        keys[keyId(r, c)] = slot.set;
        this.refs.set(keyId(r, c), slot.ref);
      }
    }
    return keys;
  }
  private async writeKeys(list: KeyWrite[]): Promise<void> {
    await this.bridge?.write(
      list.flatMap((w) => {
        const ref = this.refs.get(w.id);
        return ref === undefined ? [] : [{ ref, travel: w.travel, rt: w.rt }];
      }),
    );
  }

  /** VIA ışığı ilk bağlanışta aranır; cevap vermeyen kanal sürücüyü kilitlediği için yeniden açılır ve bir daha denenmez. */
  private async readVia(protocol: number): Promise<LightBridge | null> {
    if (this.channel === null || protocol < VIA_LIGHT) return null;
    for (const channel of this.channel ? [this.channel] : VIA_CHANNELS) {
      try {
        const light = await viaLight(this.lib, channel, this.limit);
        this.channel = channel;
        return light;
      } catch (e) {
        if (viaUnhandled(e)) continue;
        await this.reopen();
        if (this.channel) throw e;
        break;
      }
    }
    this.channel = null;
    return null;
  }

  /* Kalıcı kayıt ışığı bir an dondurur ve belleği yorar: değişiklikler bitince bir kez yapılır. */
  private saveSoon(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.saveNow(), SAVE_DELAY);
  }
  private async saveNow(): Promise<void> {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.canSave || !this.lamp?.save) return;
    try {
      await this.lamp.save();
    } catch (e) {
      this.canSave = false;
      if (viaUnhandled(e)) return;
      // Kayıt komutuna cevap vermeyen klavyede sürücü kilitlenir; yeniden açılır ve bu komut bir daha gönderilmez.
      await this.reopen().catch(() => undefined);
      this.lamp = await this.readVia(VIA_LIGHT).catch(() => this.lamp);
    }
  }

  private async readMatrix(st: KeyboardStatus): Promise<void> {
    const cols = Number(/^\d+x(\d+)/.exec(st.layout ?? "")?.[1]);
    if (!cols) return;
    const codes = await this.lib.call<number[] | null>("readKeymap").catch(() => null);
    if (codes) this.matrix = Array.from({ length: Math.ceil(codes.length / cols) }, (_, r) => codes.slice(r * cols, (r + 1) * cols));
  }
  private async findBridge(st: KeyboardStatus): Promise<void> {
    this.bridge = keyBridge(this.lib, st);
    if (!this.bridge) return;
    try {
      await this.readKeys();
      this.client.readKeys = () => this.readKeys();
      this.client.writeKeys = (list) => this.writeKeys(list);
    } catch {
      this.bridge = null;
      this.matrix = null;
    }
  }
  private lightState(st: KeyboardStatus): KeyboardLight | null {
    if (this.atk) return atkState(this.atk);
    if (this.lamp) return this.lamp.state;
    const level = st.brightness;
    const effects = effectNames(st.lightingEffects ?? []);
    if (!level || !effects.length || !this.lib.has("setLightingEffect", "setBrightness")) return null;
    // Razer klavyeler hangi efektin çalıştığını söylemez: son seçilen gösterilir.
    const blind = st.brand === RAZER;
    const last = this.memory.get().light;
    return {
      modes: effects.map((f) => f.name),
      mode: effects.find((f) => (blind ? f.name === last : f.id === st.lightingEffect))?.name ?? null,
      ...(blind ? { blind: true } : {}),
      color: null,
      brightness: Math.round(((level.value - level.min) / Math.max(1, level.max - level.min)) * 100),
    };
  }
  private nameOf(st: KeyboardStatus): string {
    if (this.shownName) return this.shownName;
    return st.name.toLowerCase().includes(st.brand.toLowerCase()) || st.atk || this.isVia ? st.name : `${st.brand} ${st.name}`;
  }
  private async readStatus(): Promise<KeyboardState> {
    const st = await this.lib.call<KeyboardStatus>("readStatus");
    const atk = st.atk;
    this.atk = (atk?.light as AtkLight | null | undefined) ?? null;
    if (this.perKey && !this.matrix) await this.readMatrix(st);
    if (!this.perKey && this.bridge === undefined) await this.findBridge(st);
    this.lamp = this.isVia ? await this.readVia(st.via?.protocolVersion ?? 0) : this.perKey ? null : await lightBridge(this.lib, st);
    if (this.isVia && this.lamp) {
      this.client.previewLight = (l) => this.previewLight(l);
      this.client.readLight = () => this.readLight();
    }
    const limits = atk?.travelLimits;
    const travelLimits = this.bridge ? this.bridge.travel : limits ? { min: limits.travelMin || 0.1, max: limits.travelMax, step: limits.travelStep || 0.1 } : DEFAULT_TRAVEL;
    const rtLimits = this.bridge ? this.bridge.rtRange : limits && limits.rtMax > 0 ? { min: limits.rtMin || 0.05, max: limits.rtMax, step: limits.rtStep || 0.05 } : DEFAULT_TRIGGER;
    return {
      name: this.nameOf(st),
      firmware: st.firmware,
      connection: st.connectionType === "Unknown" ? null : st.connectionType,
      online: true,
      batteryPercent: st.batteryPercent ?? null,
      charging: st.batteryState === "Charging",
      matrix: this.matrix,
      ...(this.bridge ? { rtMode: this.bridge.rt } : {}),
      travelLimits,
      rtLimits,
      pollingRateHz: st.pollingRateHz ?? null,
      pollingRates: [...(st.supportedPollingRates ?? [])],
      deadZone: atk?.deadZone ?? null,
      gameMode: atk?.gameMode ?? null,
      sleepSeconds: atk?.sleepSeconds != null && SLEEPS.includes(atk.sleepSeconds) ? atk.sleepSeconds : null,
      sleepOptions: SLEEPS,
      light: this.lightState(st),
    };
  }

  private async previewLight(l: Light): Promise<void> {
    if (this.saveTimer !== undefined) this.saveSoon();
    await this.lamp?.write(l);
  }
  private async readLight(): Promise<KeyboardLight | null> {
    this.lamp = await this.readVia(VIA_LIGHT);
    return this.lamp?.state ?? null;
  }
  private async setLight(l: Light): Promise<void> {
    if (this.lib.has("setLightConfig")) {
      await this.lib.call("setLightConfig", atkConfig(l, this.atk));
      return;
    }
    if (this.lamp) {
      await this.lamp.write(l);
      if (this.lamp.save) this.saveSoon();
      this.keep?.();
      return;
    }
    if (!this.lib.has("setLightingEffect", "setBrightness")) throw new PlainError(tx("Bu klavyenin ışığı buradan değişmiyor."));
    const st = await this.lib.call<KeyboardStatus>("readStatus");
    const effect = effectNames(st.lightingEffects ?? []).find((x) => x.name === l.mode);
    const level = st.brightness;
    if (effect && effect.id !== st.lightingEffect) {
      await this.lib.call("setLightingEffect", effect.id);
      if (st.brand === RAZER) this.memory.set({ light: effect.name });
    }
    if (level && l.brightness != null) await this.lib.call("setBrightness", Math.round(level.min + (l.brightness / 100) * (level.max - level.min)));
  }

  private async close(): Promise<void> {
    if (this.saveTimer !== undefined) await this.saveNow();
    if (this.lib.has("close")) await this.lib.call("close");
  }
  /** Sürücünün taşıdığı metotlara göre okuma ve yazma işleri. */
  private build(): KeyboardClient {
    const write = <T>(method: string): ((v: T) => Promise<unknown>) | undefined => (this.lib.has(method) ? (v) => this.lib.call(method, v) : undefined);
    const client: KeyboardClient = {
      open: async () => {
        if (this.lib.has("open")) await this.lib.call("open");
      },
      close: () => this.close(),
      readStatus: () => this.readStatus(),
      setPollingRate: write("setPollingRate"),
      setDeadZone: write("setDeadZone"),
      setSleep: write("setSleep"),
      setLight: (l) => this.setLight(l),
      setGameMode: this.lib.has("setFlag") ? (on) => this.lib.call("setFlag", "gameMode", on) : undefined,
    };
    if (this.perKey) {
      client.readKey = async (r, c) => {
        const travel = await this.lib.call<number>("readKeyTravel", r, c);
        const { enabled, press, release } = await this.lib.call<RapidTrigger>("readKeyRapidTrigger", r, c);
        return { travel, rt: { enabled, press, release } };
      };
      client.setKeyTravel = (r, c, mm) => this.lib.call("setKeyTravel", r, c, mm);
      client.setKeyRapidTrigger = (r, c, rt) => this.lib.call("setKeyRapidTrigger", r, c, rt);
    }
    return client;
  }
}
export const wrapKeyboard = (raw: object, shownName?: string): KeyboardClient => new KeyboardAdapter(raw, shownName).client;
