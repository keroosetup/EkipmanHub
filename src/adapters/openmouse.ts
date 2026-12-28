import { createSupportedClient as mouseClient, clientSupportScore as mouseScore, type MouseStatus } from "@openmouse/protocol/drivers";
import { createSupportedClient as keyClient, clientSupportScore as keyScore, type KeyboardStatus } from "@openmouse/keyboard-protocol/drivers";
import type { KeyboardClient, KeyboardState, KeySetting, LightingState, Lod, MouseClient, MouseState } from "../core/types";
import { WLMOUSE_BUTTON_OPTIONS } from "@openmouse/protocol/wlmouse";
import { keyId } from "../core/keys";
import { modeLimit } from "../core/limits";
import { arrange, effectNames, keyBridge, lightBridge, VIA_CHANNELS, viaLight, type KeyBridge, type LightBridge } from "./bridges";
import { lightOf, receiver } from "./receiver";
import type { DriverModule, Session } from "./registry";

/* OpenMouse sürücüleri (AGPL-3.0) aynı adlı isteğe bağlı metotları paylaşır; burada bizim arayüzümüze çevrilir. */
type Any = Record<string, (...a: unknown[]) => Promise<unknown>>;
import { ATK_KEYBOARDS } from "@openmouse/keyboard-protocol/atk";
import LIGHTS from "./wlmouse-light.json";
const has = (c: Any, m: string) => typeof c[m] === "function";
const WL_BUTTONS: readonly string[] = WLMOUSE_BUTTON_OPTIONS;

export function mapMouse(st: MouseStatus, c: Any): MouseState {
  const ui = st.ui ?? {}, ready = ui.settingsReady !== false, on = <T,>(v: T, hide?: boolean) => (ready && !hide ? v : null);
  const call = <T,>(m: string): T | undefined => { try { return has(c, m) ? (c[m]!() as unknown as T) : undefined; } catch { return undefined; } };
  const ed = ui.dpiStageEditor, opts = ed ? null : call<number[]>("getDpiOptions");
  const stages = st.dpiStages?.length && has(c, "setDpiStageValue") ? st.dpiStages : [st.dpi];
  const single = !(st.dpiStages?.length && has(c, "setDpiStageValue"));
  const limits = ed ? { min: ed.minDpi, max: ed.maxDpi, step: ed.stepDpi, maxStages: ed.maxStages, countEditable: ed.countEditable !== false && has(c, "setDpiStageCount") }
    : opts && opts.length > 1 ? { min: opts[0]!, max: opts.at(-1)!, step: opts[1]! - opts[0]!, maxStages: stages.length, countEditable: false } : undefined;
  const rates = st.supportedPollingRates ?? call<number[]>("getSupportedPollingRates") ?? [];
  const l = st.lighting;
  return {
    name: st.name.toLowerCase().startsWith(st.brand.toLowerCase()) ? st.name.replace(/^(Attack Shark mouse) \(.*\)$/, "$1") : `${st.brand} ${st.name}`, firmware: st.firmware ?? [], online: !ui.receiverOnly, connection: st.connectionType ?? null,
    batteryPercent: st.batteryPercent, charging: /^(Charging|Almost)/.test(st.batteryState),
    dpi: st.dpi, ...(ready && limits ? { dpiStages: stages, dpiStagesY: single ? [st.dpiY ?? st.dpi] : st.dpiStagesY, dpiStageColors: single ? undefined : st.dpiStageColors, dpiLimits: limits } : {}),
    ...(single ? {} : { activeDpiStage: st.activeDpiStage }), separateAxes: !!st.supportsSeparateDpiAxes,
    pollingRateHz: st.pollingRateHz, pollingRates: ready && !ui.pollingReadOnly && !ui.hidePollingCard ? rates : [],
    lod: on(st.liftOffDistance), lods: st.supportedLiftOffDistances ?? (["Low", "Medium", "High"] as Lod[]).filter((x) => x !== "Low" || !ui.hideLodLow),
    debounceMs: on(st.debounceMs), debounceOptions: call<number[]>("getDebounceOptions"), debounceMax: call<number>("getDebounceMaxMs"),
    sleepSeconds: on(st.sleepTimeout, ui.hideSleepCard), sleepOptions: call<number[]>("getSleepOptions"),
    motionSync: on(st.motionSync, ui.hideProcessingCard || ui.hideMotionSync), angleSnapping: on(st.angleSnapping, ui.hideProcessingCard || ui.hideAngleSnapping), rippleControl: on(st.rippleControl, ui.hideProcessingCard || ui.hideRippleControl),
    performanceMode: on(st.performanceMode ?? st.hyperMode), turboMode: on(st.turboMode), longRangeMode: on(st.longRangeMode),
    ...(ready && st.buttonMappings && st.buttonOptions ? { buttons: st.buttonMappings, buttonOptions: st.buttonOptions } : {}),
    // MCHOSE MagDock mouse değil, ışıklı şarj tabanıdır: ayar ızgarası olmasa da ışığı değişir.
    lighting: (ready || ui.family === "mchose-dock") && l ? lightOf(l) : null,
  };
}

/* WLMouse: alıcı ışığı ve tuş atamaları. Paketler Creationsss/wl-mouse (AGPL-3.0) projesindeki tanıma göre. */
const FX: Record<number, string> = { 0: "Kapalı", 1: "Renk döngüsü", 2: "Dalga", 4: "Sabit", 5: "Nefes alma", 6: "Pil durumu göstergesi" };
const WAVE = [28, 48, 68, 88, 108, 128], hex2 = (n: number) => n.toString(16).padStart(2, "0");
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function wlExtras(c: Any) {
  const dev = (c as unknown as { device?: HIDDevice }).device;
  if (dev?.vendorId !== 0x36a7 || !has(c, "request")) return null;
  const light = (LIGHTS as Record<string, { id: number; fx: number[]; wired: boolean }>)[dev.productId.toString(16)], codes = light ? [0, ...light.fx] : [];
  const target = light?.wired ? 2 : light?.id, zone = light?.wired ? 1 : 0;
  const ask = (command: number, length: number, args: number[]) => c.request!({ target, page: 2, command, length, args, attempts: 4 }) as Promise<Uint8Array>;
  const readLight = async (): Promise<LightingState | null> => {
    const e = await ask(0x80, 26, [1]), b = await ask(0x82, 3, [1, zone]), code = e[2] ?? -1, inv = (7 - (e[4] ?? 4)) & 0xff, part = (i: number) => hex2(e[i] ?? 255);
    if (!codes.includes(code)) return null;
    const speed = code === 2 ? WAVE.indexOf(inv) + 1 : inv;
    return { modes: codes.map((x) => FX[x]!), mode: FX[code]!, color: `#${part(5)}${part(6)}${part(7)}`, brightness: Math.ceil(((b[2] ?? 255) * 100) / 255), speed: speed >= 1 && speed <= 6 ? speed : 3, speeds: [1, 2, 3, 4, 5, 6], colorModes: ["Sabit", "Nefes alma"], speedModes: ["Dalga", "Nefes alma"] };
  };
  return {
    async read(st: MouseStatus): Promise<Partial<MouseState>> {
      const dongleLight = light ? await readLight().catch(() => null) : null;
      const map = st.buttonMappings ?? (has(c, "readButtonMappings") ? ((await c.readButtonMappings!(st.activeProfile ?? 1).catch(() => null)) as Record<string, string> | null) : null);
      return { dongleLight, ...(map && WL_BUTTONS && Object.keys(map).length === 5 ? { buttons: map, buttonOptions: [...new Set([...WL_BUTTONS, ...Object.values(map)])] } : {}) };
    },
    setLight: light ? async (l: LightingState) => {
      const code = Number(Object.keys(FX).find((k) => FX[Number(k)] === l.mode)); if (!codes.includes(code)) throw new Error("Bu alıcıda böyle bir ışık modu yok.");
      const speed = l.speed ?? 3;
      await ask(0x02, 3, [1, zone, Math.floor(((l.brightness ?? 100) * 255) / 100)]);
      await ask(0x00, 8, [1, 0, code, code === 2 ? 1 : 0, (7 - (code === 2 ? WAVE[speed - 1]! : speed)) & 0xff, ...rgb(l.color ?? "#ffffff")]);
    } : undefined,
  };
}

export function wrapMouse(raw: unknown): MouseClient {
  const c = raw as Any, wl = wlExtras(c), rx = receiver(raw), writes = rx.writes(); let last: MouseStatus | null = null;
  const one = (m: string) => (has(c, m) ? (v: unknown) => c[m]!(v) : undefined);
  return {
    open: async () => { await c.open?.(); }, close: async () => { await c.close?.(); },
    readStatus: async () => { last = (await c.readStatus!()) as MouseStatus; const base = mapMouse(last, c), own = last.ui?.settingsReady !== false || last.ui.receiverOnly || last.ui.family === "mchose-dock" ? rx.read(last) : {}, more = await wl?.read(last); return { ...base, ...own, ...more, dongleLight: more?.dongleLight ?? own.dongleLight ?? null }; },
    setPollingRate: one("setPollingRate"), setActiveDpiStage: one("setActiveDpiStage"), setLod: one("setLiftOffDistance"), setDebounce: one("setDebounceTime"), setSleep: one("setSleepTimeout"),
    setMotionSync: one("setMotionSync"), setAngleSnapping: one("setAngleSnapping"), setRippleControl: one("setRippleControl"), setPerformanceMode: one("setPerformanceMode") ?? one("setHyperMode"), setTurboMode: one("setTurboMode"), setLongRangeMode: one("setLongRangeMode"),
    setButton: has(c, "setButtonMapping") ? (b, a) => c.setButtonMapping!(b, a) : undefined,
    ...writes, ...(wl?.setLight ? { setDongleLight: wl.setLight } : {}),
    setDpiStages: has(c, "setDpi") || has(c, "setDpiStageValue") ? async (next) => {
      const now = last?.dpiStages ?? [];
      if (!now.length || !has(c, "setDpiStageValue")) { await c.setDpi!(next[0]!.x, next[0]!.y); return; }
      if (next.length !== now.length) await c.setDpiStageCount!(next.length);
      for (const [i, s] of next.entries()) {
        const y = last?.dpiStagesY?.[i] ?? now[i];
        if (now[i] !== s.x || y !== s.y) await (s.x === s.y ? c.setDpiStageValue!(i, s.x) : c.setDpiStageValue!(i, s.x, s.y));
        if (s.color && has(c, "setDpiStageColor") && last?.dpiStageColors?.[i]?.toLowerCase() !== s.color.toLowerCase()) await c.setDpiStageColor!(i, s.color);
      }
    } : undefined,
  };
}

/* ATK aydınlatma modları; numaralar ve hangi modun renk/hız aldığı OpenATK (MIT) projesinden. c: renk, s: hız */
export const ATK_FX: readonly (readonly [number, string, string])[] = [[0, "Kapalı", ""], [1, "Özel", ""], [2, "Tek renk sabit", "c"], [3, "Odak", "c"], [4, "Dikey gökkuşağı", "c"], [5, "Yatay gökkuşağı", "c"], [6, "Nefes alma", "cs"], [7, "Dalgalanan şerit", "cs"], [8, "Lazer", "cs"], [9, "Rüzgâr gülü", "cs"], [11, "Girdap", "cs"], [13, "Renk döngüsü", "s"], [14, "Akan ışık", "s"], [19, "Renkli girdap", "s"], [23, "Çift girdap", "s"], [25, "Yılbaşı", "s"], [26, "Renkli nefes", "cs"], [28, "Süzülen renkler", "cs"], [30, "Dijital yağmur", ""], [31, "Basınca yanan", "cs"], [36, "Artı", "cs"], [39, "Parmak dalgası", "cs"], [41, "Parmak gökkuşağı", "cs"]];
interface AtkLight { effect: number; speed: number; color: readonly [number, number, number]; brightness: number; colorful: boolean }
const atkLight = (l: AtkLight): KeyboardState["light"] => ({ modes: ATK_FX.map((f) => f[1]), mode: ATK_FX.find((f) => f[0] === l.effect)?.[1] ?? null, color: `#${l.color.map(hex2).join("")}`, brightness: Math.min(100, l.brightness), speed: l.speed, speedMax: 255, colorModes: ATK_FX.filter((f) => f[2].includes("c")).map((f) => f[1]), speedModes: ATK_FX.filter((f) => f[2].includes("s")).map((f) => f[1]) });

export function wrapKeyboard(raw: unknown, shownName?: string): KeyboardClient {
  let c = raw as Any; let matrix: number[][] | null = null, atk: AtkLight | null = null;
  // Köprüler ilk okumada kurulur: hangi markanın hangi yeteneği var, cihazın kendi cevabından anlaşılır.
  let bridge: KeyBridge | null | undefined, lamp: LightBridge | null = null, refs = new Map<string, number>(), via: readonly [number, number] | null | undefined;
  const isVia = has(c, "readSwitchMatrix");
  const limit = modeLimit((c as unknown as { device?: HIDDevice }).device);
  const table = async () => { const slots = await bridge!.read(); if (!matrix) { matrix = arrange(slots.map((s) => s.usage)); }
    const byUsage = new Map(slots.map((s) => [s.usage, s] as const).reverse()), keys: Record<string, KeySetting> = {}; refs = new Map();
    matrix.forEach((row, r) => row.forEach((u, k) => { const s = byUsage.get(u); if (s) { keys[keyId(r, k)] = s.set; refs.set(keyId(r, k), s.ref); } })); return keys; };
  /** VIA ışığı ilk bağlanışta aranır; cevap vermeyen kanal sürücüyü kilitlediği için yeniden açılır ve bir daha denenmez. */
  const readVia = async (protocol: number) => {
    if (via === null || protocol < VIA_LIGHT) return null;
    for (const ch of via ? [via] : VIA_CHANNELS) { try { const l = await viaLight(c, ch[0], ch[1], limit); via = ch; return l; } catch (e) { if ((e as Error).name === "ViaUnhandledError") continue; const dev = (c as unknown as { device: HIDDevice }).device; await c.close?.().catch(() => undefined); const next = keyClient(dev as never); if (next) { c = next as unknown as Any; await c.open?.(); } if (via) throw e; break; } }
    via = null; return null;
  };
  /* Kalıcı kayıt ışığı bir an dondurur ve belleği yorar: değişiklikler bitince bir kez yapılır. */
  let later: ReturnType<typeof setTimeout> | undefined, saves = true;
  const saveNow = async () => {
    clearTimeout(later); later = undefined; if (!saves || !lamp?.save) return;
    try { await lamp.save(); } catch (e) {
      saves = false; if ((e as Error).name === "ViaUnhandledError") return;
      // Kayıt komutuna cevap vermeyen klavyede sürücü kilitlenir; yeniden açılır ve bu komut bir daha gönderilmez.
      const dev = (c as unknown as { device: HIDDevice }).device; await c.close?.().catch(() => undefined); const next = keyClient(dev as never); if (next) { c = next as unknown as Any; await c.open?.().catch(() => undefined); lamp = await readVia(VIA_LIGHT).catch(() => lamp); }
    }
  };
  const saveSoon = () => { clearTimeout(later); later = setTimeout(() => void saveNow(), 700); };
  const perKey = has(c, "readKeyTravel") && has(c, "readKeyRapidTrigger") && has(c, "readKeymap");
  const client: KeyboardClient = {
    open: async () => { await c.open?.(); }, close: async () => { if (later) await saveNow(); await c.close?.(); },
    readStatus: async () => {
      const st = (await c.readStatus!()) as KeyboardStatus, a = st.atk, lim = a?.travelLimits;
      atk = (a?.light as AtkLight | null | undefined) ?? null;
      if (perKey && !matrix) {
        const cols = Number(/^\d+x(\d+)/.exec(st.layout ?? "")?.[1]), codes = cols ? ((await c.readKeymap!().catch(() => null)) as number[] | null) : null;
        if (codes) matrix = Array.from({ length: Math.ceil(codes.length / cols) }, (_, r) => codes.slice(r * cols, (r + 1) * cols));
      }
      const b = st.brightness, fx = st.lightingEffects && effectNames(st.lightingEffects);
      if (!perKey && bridge === undefined) { bridge = keyBridge(c, st); if (bridge) try { await table(); client.readKeys = table; client.writeKeys = (list) => bridge!.write(list.flatMap((w) => { const ref = refs.get(w.id); return ref == null ? [] : [{ ref, travel: w.travel, rt: w.rt }]; })); } catch { bridge = null; matrix = null; } }
      lamp = isVia ? await readVia(st.via?.protocolVersion ?? 0) : perKey ? null : await lightBridge(c, st);
      if (isVia && lamp) { client.previewLight = async (l) => { if (later) saveSoon(); await lamp?.write(l); }; client.readLight = async () => { lamp = await readVia(VIA_LIGHT); return lamp?.state ?? null; }; }
      return {
        name: shownName ?? (st.name.toLowerCase().includes(st.brand.toLowerCase()) || st.atk || isVia ? st.name : `${st.brand} ${st.name}`), firmware: st.firmware, connection: st.connectionType === "Unknown" ? null : st.connectionType, online: true,
        batteryPercent: st.batteryPercent ?? null, charging: st.batteryState === "Charging", matrix,
        ...(bridge ? { rtMode: bridge.rt } : {}),
        travelLimits: bridge ? bridge.travel : lim ? { min: lim.travelMin || 0.1, max: lim.travelMax, step: lim.travelStep || 0.1 } : { min: 0.1, max: 3.3, step: 0.05 },
        rtLimits: bridge ? bridge.rtRange : lim && lim.rtMax > 0 ? { min: lim.rtMin || 0.05, max: lim.rtMax, step: lim.rtStep || 0.05 } : { min: 0.05, max: 2, step: 0.05 },
        pollingRateHz: st.pollingRateHz ?? null, pollingRates: [...(st.supportedPollingRates ?? [])],
        deadZone: a?.deadZone ?? null, gameMode: a?.gameMode ?? null,
        sleepSeconds: a?.sleepSeconds != null && [60, 180, 300, 600, 1800, 65535].includes(a.sleepSeconds) ? a.sleepSeconds : null, sleepOptions: [60, 180, 300, 600, 1800, 65535],
        light: atk ? atkLight(atk) : lamp ? lamp.state : b && fx?.length && has(c, "setLightingEffect") && has(c, "setBrightness") ? { modes: fx.map((f) => f.name), mode: fx.find((f) => f.id === st.lightingEffect)?.name ?? null, color: null, brightness: Math.round(((b.value - b.min) / Math.max(1, b.max - b.min)) * 100) } : null,
      } satisfies KeyboardState;
    },
    setPollingRate: has(c, "setPollingRate") ? (v) => c.setPollingRate!(v) : undefined,
    setDeadZone: has(c, "setDeadZone") ? (z) => c.setDeadZone!(z) : undefined,
    setSleep: has(c, "setSleep") ? (v) => c.setSleep!(v) : undefined,
    setLight: has(c, "setLightConfig") ? async (l) => {
      const f = ATK_FX.find((x) => x[1] === l.mode); if (!f || !atk) throw new Error("Bu ışık modu bilinmiyor.");
      const color = rgb(l.color ?? "#ffffff") as [number, number, number];
      // Renk seçildiyse "çok renkli" kapatılır, yoksa seçilen renk görünmez.
      const colorful = f[2].includes("c") && color.join() !== atk.color.join() ? false : atk.colorful;
      await c.setLightConfig!({ effect: f[0], speed: l.speed ?? atk.speed, color, brightness: l.brightness ?? atk.brightness, colorful });
    } : async (l) => {
      if (lamp) { await lamp.write(l); if (lamp.save) saveSoon(); return; }
      if (!has(c, "setLightingEffect") || !has(c, "setBrightness")) throw new Error("Bu klavyenin ışığı buradan değişmiyor.");
      const st = (await c.readStatus!()) as KeyboardStatus, fx = effectNames(st.lightingEffects ?? []).find((x) => x.name === l.mode), b = st.brightness;
      if (fx && fx.id !== st.lightingEffect) await c.setLightingEffect!(fx.id);
      if (b && l.brightness != null) await c.setBrightness!(Math.round(b.min + (l.brightness / 100) * (b.max - b.min)));
    },
    setGameMode: has(c, "setFlag") ? (v) => c.setFlag!("gameMode", v) : undefined,
    ...(perKey ? {
      readKey: async (r: number, k: number) => { const travel = (await c.readKeyTravel!(r, k)) as number, rt = (await c.readKeyRapidTrigger!(r, k)) as { enabled: boolean; press: number; release: number }; return { travel, rt: { enabled: rt.enabled, press: rt.press, release: rt.release } }; },
      setKeyTravel: (r: number, k: number, mm: number) => c.setKeyTravel!(r, k, mm), setKeyRapidTrigger: (r: number, k: number, rt: object) => c.setKeyRapidTrigger!(r, k, rt),
    } : {}),
  };
  return client;
}

/** Işık komutları VIA'nın bu sürümüyle geldi. */
const VIA_LIGHT = 11;
/** Kataloğa henüz girmemiş ATK kimlikleri (OpenATK listesinden): aynı dizilimdeki bilinen modelin yerine geçer. */
const ATK_EXTRA: Record<number, [string, string]> = { 0x1318: ["ATK RS7 Air Pikachu", "75"], 0x132c: ["ATK RS7 V3", "75"], 0x132d: ["ATK RS7 V3", "75"], 0x137a: ["ATK RS7 V3", "75"], 0x119b: ["YOGO 75 PRO", "75"], 0x119c: ["YOGO 75", "75"], 0x11ff: ["YOGO 75 PRO", "75"], 0x1200: ["YOGO 75", "75"], 0x1352: ["RX75 Turbo", "75"], 0x1167: ["ATK EDGE75", "75"], 0x10f9: ["ATK EDGE75", "75"] };
export function atkStandIn(h: HIDDevice): { id: number; name: string } | null {
  if (h.vendorId !== 0x373b || ATK_KEYBOARDS.some((k) => k.productId === h.productId)) return null;
  const name = ATK_EXTRA[h.productId]?.[0] ?? h.productName, flat = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/hex80/.test(flat)) return null;
  const twin = ATK_KEYBOARDS.find((k) => k.rows && flat.includes(k.name.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^(atk|madlions)/, "")));
  const id = twin?.productId ?? (/75|rs7/.test(flat) ? 0x1220 : /68/.test(flat) ? 0x119a : null);
  return id ? { id, name: name || "ATK klavye" } : null;
}
/** Sürücünün tanıyacağı kimlikle konuşan ince sarmalayıcı; bütün işlemler gerçek aygıta gider. */
function standIn(h: HIDDevice, productId: number): HIDDevice {
  const wraps = new Map<unknown, (e: HIDInputReportEvent) => void>();
  const f = { vendorId: h.vendorId, productId, productName: h.productName, get opened() { return h.opened; }, collections: h.collections, open: () => h.open(), close: () => h.close(), sendReport: (i: number, d: BufferSource) => h.sendReport(i, d), sendFeatureReport: (i: number, d: BufferSource) => h.sendFeatureReport(i, d), receiveFeatureReport: (i: number) => h.receiveFeatureReport(i),
    addEventListener: (t: "inputreport", fn: (e: unknown) => void) => { const w = (e: HIDInputReportEvent) => fn({ device: f, reportId: e.reportId, data: e.data }); wraps.set(fn, w); h.addEventListener(t, w); },
    removeEventListener: (t: "inputreport", fn: unknown) => { const w = wraps.get(fn); if (w) h.removeEventListener(t, w); wraps.delete(fn); } };
  return f as unknown as HIDDevice;
}

/** Aynı cihazın arayüzlerinden sürücünün en çok uyanını seçer. */
export function pick(real: readonly HIDDevice[], kind?: string): Session | null {
  const names = new Map<HIDDevice, string>(), hid = real.map((h) => { const s = atkStandIn(h); if (!s) return h; const f = standIn(h, s.id); names.set(f, s.name); return f; });
  const best = (score: (h: HIDDevice) => number) => [...hid].map((h) => ({ h, s: score(h) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)[0]?.h;
  // Aynı kimliği kullanan mouse ve klavye alıcıları var: kartın türü hangisiyse önce o denenir.
  const m = real.some((h) => h.vendorId === 0x093a && h.productId === 0x522c && !/incott/i.test(h.productName)) ? undefined : best(mouseScore as (h: HIDDevice) => number), k = kind === "mouse" && m ? undefined : best(keyScore as (h: HIDDevice) => number);
  if (k) { const c = keyClient(k as never); if (c) return { kind: "keyboard", client: wrapKeyboard(c, names.get(k)) }; }
  // Wraith W1 aynı kimliği kullanan Incott protokolüyle doğrulanmadı; Wraith'in kendi sayfasına bırakılır.
  if (m) { const c = mouseClient(m as never); if (c) return { kind: "mouse", client: wrapMouse(c) }; }
  return null;
}
export const openmouse: DriverModule = {
  id: "openmouse", level: "exact",
  brandIds: ["angry-miao", "arbiter-studio", "atk", "darmoshark", "fantech", "fgg-madlions", "finalmouse", "g-wolves", "hitscan", "ipi", "lamzu", "mchose", "ninjutso", "orbitalworks", "pulsar", "pwnage", "rawm", "scyrox", "teevolution", "valkyrie", "velota", "vgn", "vxe", "wallhack", "wlmouse", "wuque-studio", "zaopin", "razer", "logitech-g", "steelseries", "corsair", "hyperx", "asus-rog", "endgame-gear", "keychron", "glorious", "turtle-beach-roccat",
    "redragon", "microsoft", "incott", "a4tech-bloody", "motospeed", "ajazz", "aula", "huawei", "rapoo", "cooler-master", "leobog", "dareu", "thermaltake", "xiaomi", "8bitdo", "delux", "edifier-hecate", "gravastar", "vancer", "crdrako", "lunafury", "unius", "aqirys", "hator", "noir-gear", "k-snake", "vortexseries", "utechsmart", "cosmic-byte", "redgear", "sades", "amkette", "ryunix", "fater", "zaunkoenig", "lingbao", "xinmeng", "kochi",
    // Klavyeleri VIA konuşan markalar; kimlikleri via.json'da.
    "drop", "durgod", "feker", "geonworks", "kbdcraft", "kbdfans", "meletrix", "owlab", "skyloong"],
  // AK820 Pro sürücüsü yalnızca numaraya bakar; aynı numaralı başka klavyeye (Huan63) yanlış komut gitmesin.
  open: async (d, hid) => (!hid.length || d.other || (d.vendorId === 0x0c45 && [0x8009, 0x800a, 0xfdfd, 0xfefe].includes(d.productId) && d.brandId !== "ajazz") ? null : pick(hid, d.category)),
};
