import { ARBITER_PRODUCTS, arbiterLayout, arbiterWireToMatrix } from "@openmouse/keyboard-protocol/arbiter";
import { AULA_HERO_68_XS_KEYS } from "@openmouse/keyboard-protocol/aula";
import type { KeyboardStatus } from "@openmouse/keyboard-protocol/drivers";
import { KEYCHRON_WORK_MODE, keychronKeyTarget } from "@openmouse/keyboard-protocol/keychron";
import { MCHOSE_ACE68_EFFECTS, mchoseRapidTriggerStep } from "@openmouse/keyboard-protocol/mchose";
import type { KeySetting, LightingState, RapidTrigger } from "../core/types";

/* Markaların tuş hassasiyeti ve ışık metotları birbirinden farklıdır. Buradaki köprüler hepsini tek biçime çevirir:
   her tuş bir HID kodu (usage) ve cihazdaki yeri (ref) ile bilinir, mesafeler mm'dir. */
type Any = Record<string, (...a: any[]) => Promise<any>>;
type Range = { min: number; max: number; step: number };
export interface Slot { usage: number; ref: number; set: KeySetting }
export interface KeyWrite { ref: number; travel?: number; rt?: RapidTrigger }
export interface KeyBridge {
  /** full: aç/kapa ve ayrı basım-bırakma; single: tek mesafe, kapatılamaz; none: rapid trigger yok. */
  rt: "full" | "single" | "none";
  travel: Range; rtRange: Range;
  read(): Promise<Slot[]>;
  write(list: readonly KeyWrite[]): Promise<void>;
}
const has = (c: Any, ...m: string[]) => m.every((x) => typeof c[x] === "function");
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const off: RapidTrigger = { enabled: false, press: 0.1, release: 0.1 };
/** Değiştirici tuşların bit maskesi → HID kodu (Sol Ctrl, Shift, Alt, Win, sonra sağdakiler). */
const mod = (mask: number): number => { const i = [1, 2, 4, 8, 16, 32, 64, 128].indexOf(mask); return i < 0 ? 0 : 0xe0 + i; };
const group = <T>(list: readonly T[], key: (t: T) => string): T[][] => { const m = new Map<string, T[]>(); for (const x of list) { const k = key(x); (m.get(k) ?? m.set(k, []).get(k)!).push(x); } return [...m.values()]; };

/** Windows (.NET) tuş kodu → HID kodu; Arbiter klavyeleri bu kodları kullanır. */
const VK: Record<number, number> = { 8: 0x2a, 9: 0x2b, 13: 0x28, 20: 0x39, 27: 0x29, 32: 0x2c, 33: 0x4b, 34: 0x4e, 36: 0x4a, 37: 0x50, 38: 0x52, 39: 0x4f, 40: 0x51, 46: 0x4c, 48: 0x27, 91: 0xe3, 160: 0xe1, 161: 0xe5, 162: 0xe0, 163: 0xe4, 164: 0xe2, 165: 0xe6, 186: 0x33, 187: 0x2e, 188: 0x36, 189: 0x2d, 190: 0x37, 191: 0x38, 192: 0x35, 219: 0x2f, 220: 0x31, 221: 0x30, 222: 0x34, 226: 0x64, 245: 0x5221 };
for (let i = 0; i < 26; i++) VK[65 + i] = 4 + i;
for (let i = 1; i < 10; i++) VK[48 + i] = 0x1d + i;
for (let i = 0; i < 12; i++) VK[112 + i] = 0x3a + i;

export function keyBridge(raw: unknown, st: KeyboardStatus): KeyBridge | null {
  const c = raw as Any, profile = st.activeProfile ?? 0;
  if (st.mchose?.travel && st.mchose.layout) {
    const layout = st.mchose.layout;
    return {
      rt: "full", travel: { min: 0.1, max: 3.4, step: 0.01 }, rtRange: { min: 0.02, max: 2, step: 0.01 },
      read: async () => { const t = await c.readKeyTravel!(profile); return layout.flatMap((k) => { const x = t[k.index]; return x ? [{ usage: k.usage === 0xff ? 0x5221 : k.usage, ref: k.index, set: { travel: r3(x.actuation * 0.01), rt: { enabled: x.keyMode > 0, press: r3(x.rapidTriggerPress * mchoseRapidTriggerStep(x.pressPrecision).stepMm), release: r3(x.rapidTriggerRelease * mchoseRapidTriggerStep(x.releasePrecision).stepMm) } } }] : []; }); },
      write: async (list) => {
        const now = await c.readKeyTravel!(profile);
        await c.setKeyTravel!(profile, list.map((w) => {
          const k = now[w.ref], u: Record<string, number | boolean> = { index: w.ref };
          if (w.travel != null) u.actuation = Math.round(w.travel * 100);
          if (w.rt) {
            if (w.rt.enabled !== k.keyMode > 0) u.rapidTrigger = w.rt.enabled;
            if (w.rt.enabled) for (const [mm, steps, precision, field] of [[w.rt.press, "rapidTriggerPress", k.pressPrecision, "pressPrecision"], [w.rt.release, "rapidTriggerRelease", k.releasePrecision, "releasePrecision"]] as const) {
              const p = mchoseRapidTriggerStep(precision), n = mm / p.stepMm;
              // Tuşun ince hassasiyeti bu mesafeye yetmiyorsa 0,01 mm adımına geçilir.
              if (n > p.max + 1e-6) { u[field] = 0; u[steps] = Math.round(mm * 100); } else u[steps] = Math.round(n);
            }
          }
          return u;
        }));
      },
    };
  }
  if (st.arbiter?.travel) {
    const a = st.arbiter, product = ARBITER_PRODUCTS.find((p) => p.productId === a.productId && p.protocol === a.protocol && p.vendorId === a.vendorId); if (!product) return null;
    const keys = arbiterLayout(product).matrix;
    return {
      rt: "single", travel: { min: 0.1, max: 3.8, step: 0.1 }, rtRange: { min: 0.1, max: 2.4, step: 0.1 },
      read: async () => ((await c.readTravel!()) as { make: number; break: number }[]).flatMap((t, i) => { const at = arbiterWireToMatrix(product, "travel", i), usage = at == null ? 0 : VK[keys[at]?.keyCode ?? 0] ?? 0; return usage ? [{ usage, ref: i, set: { travel: t.make / 10, rt: { enabled: true, press: t.break / 10, release: t.break / 10 } } }] : []; }),
      write: async (list) => { await c.setKeyTravel!(list.map((w) => ({ index: w.ref, ...(w.travel != null ? { make: Math.round(w.travel * 10) } : {}), ...(w.rt ? { break: Math.round(w.rt.press * 10) } : {}) }))); },
    };
  }
  if (st.aula && has(c, "readKeyTravel", "setKeyTravel", "readRapidTrigger", "setRapidTrigger")) {
    const system = st.aula.systemMode === "macOS" ? 1 : 0, ids = AULA_HERO_68_XS_KEYS.map((k) => k.keyId);
    const usage = (code: number) => (code === 0x0d000000 ? 0x5221 : code > 0xffff ? mod(code >>> 16) : code);
    return {
      rt: "full", travel: { min: 0.1, max: 3.4, step: 0.01 }, rtRange: { min: Math.max(0.01, (st.aula.minRtUm ?? 10) / 1000), max: 2, step: 0.01 },
      read: async () => {
        const t = new Map((await c.readKeyTravel!(0, system, ids)).map((x: { keyId: number; travelUm: number }) => [x.keyId, x.travelUm])), rt = new Map<number, { enabled: boolean; pressUm: number; releaseUm: number }>((await c.readRapidTrigger!(0, system, ids)).map((x: { keyId: number }) => [x.keyId, x]));
        return AULA_HERO_68_XS_KEYS.flatMap((k) => { const v = t.get(k.keyId) as number | undefined, x = rt.get(k.keyId); return v && x ? [{ usage: usage(k.defaultKeycode), ref: k.keyId, set: { travel: r3(v / 1000), rt: { enabled: x.enabled, press: r3(x.pressUm / 1000), release: r3(x.releaseUm / 1000) } } }] : []; });
      },
      write: async (list) => {
        const t = list.filter((w) => w.travel != null).map((w) => ({ keyId: w.ref, travelUm: Math.round(w.travel! * 1000) })), rt = list.filter((w) => w.rt).map((w) => ({ keyId: w.ref, enabled: w.rt!.enabled, pressUm: Math.round(w.rt!.press * 1000), releaseUm: Math.round(w.rt!.release * 1000) }));
        if (t.length) await c.setKeyTravel!(0, system, t);
        if (rt.length) await c.setRapidTrigger!(0, system, rt);
      },
    };
  }
  if (st.aulaHfd && has(c, "readMagneticRt", "setMagneticRt", "readKeyMatrix")) {
    let map: Map<number, number> | null = null;
    return {
      rt: "full", travel: { min: 0.1, max: 3.8, step: 0.01 }, rtRange: { min: 0.02, max: 2, step: 0.01 },
      read: async () => {
        map ??= new Map((await c.readKeyMatrix!()).flatMap((b: { slot: number; kind: string; hidUsage?: number; modMask?: number }) => (b.kind === "keyboard" ? [[b.slot, b.hidUsage || mod(b.modMask ?? 0)]] : [])));
        return (await c.readMagneticRt!()).flatMap((x: { slot: number; axisType: number; actuationMm: number; rapidTriggerEnabled: boolean; pressRtMm: number; releaseRtMm: number }) => { const usage = map!.get(x.slot); return x.axisType && usage && x.actuationMm > 0 ? [{ usage, ref: x.slot, set: { travel: r3(x.actuationMm), rt: x.rapidTriggerEnabled ? { enabled: true, press: r3(x.pressRtMm), release: r3(x.releaseRtMm) } : off } }] : []; });
      },
      write: async (list) => { await c.setMagneticRt!(list.map((w) => ({ slot: w.ref, ...(w.travel != null ? { actuationMm: w.travel } : {}), ...(w.rt ? { rapidTriggerEnabled: w.rt.enabled, ...(w.rt.enabled ? { pressRtMm: w.rt.press, releaseRtMm: w.rt.release } : {}) } : {}) }))); },
    };
  }
  if (has(c, "readTravelMm", "writeTravelMm", "readKeymap")) { // Attack Shark K85: rapid trigger'ı açan bitin anlamı doğrulanmadığı için yalnızca tetiklenme yazılır
    return {
      rt: "none", travel: { min: 0.1, max: 4, step: 0.1 }, rtRange: { min: 0.1, max: 2, step: 0.1 },
      read: async () => { const map = (await c.readKeymap!()) as { kind: number; usage: number; modifier: number }[], t = (await c.readTravelMm!()) as number[]; return map.flatMap((k, i) => { const usage = k.kind === 0 ? k.usage || mod(k.modifier) : 0; return usage ? [{ usage, ref: i, set: { travel: r3(t[i]!), rt: off } }] : []; }); },
      write: async (list) => { for (const w of list) if (w.travel != null) await c.writeTravelMm!(w.ref, w.travel); },
    };
  }
  if (has(c, "readActuationTravel", "writeActuationSlot", "readKeymap") && st.ui?.settingsReady) {
    return {
      rt: "none", travel: { min: 0.1, max: 3.3, step: 0.05 }, rtRange: { min: 0.1, max: 2, step: 0.1 },
      read: async () => { const map = (await c.readKeymap!()) as { kind: number; usage: number; modifier: number }[], t = (await c.readActuationTravel!()) as number[]; return map.flatMap((k, i) => { const usage = k.kind === 0 ? k.usage || mod(k.modifier) : 0; return usage && t[i] ? [{ usage, ref: i, set: { travel: r3(t[i]! * 0.005), rt: off } }] : []; }); },
      write: async (list) => { for (const w of list) if (w.travel != null) await c.writeActuationSlot!(w.ref, Math.round(w.travel / 0.005)); },
    };
  }
  if (st.keychron && has(c, "readProfile", "setTravel", "saveProfile", "readKeymap")) {
    const { unit, travel, cols } = st.keychron, n = (mm: number) => Math.round(mm / unit); let map: number[][] | null = null;
    return {
      rt: "full", travel: { min: travel?.min ?? 0.2, max: travel?.max ?? 3.5, step: unit < 0.01 ? 0.01 : unit }, rtRange: { min: Math.max(unit, 0.01), max: 2, step: unit < 0.01 ? 0.01 : unit },
      read: async () => {
        map ??= (await c.readKeymap!(0)) as number[][]; const p = await c.readProfile!();
        return map.flatMap((row, r) => row.flatMap((code, k) => {
          const own = p.keys[r]?.[k]; if (!own || own.advanceMode || code < 4 || code > 0xe7) return [];
          const s = own.mode === KEYCHRON_WORK_MODE.global ? p.global : own;
          return [{ usage: code, ref: r * cols + k, set: { travel: r3(s.distance * unit), rt: { enabled: s.mode === KEYCHRON_WORK_MODE.quickTrigger, press: r3(s.advancePress * unit), release: r3(s.advanceRelease * unit) } } }];
        }));
      },
      write: async (list) => {
        const now = new Map((await keychronNow(c, unit, cols)).map((x) => [x.ref, x.set]));
        const full = list.map((w) => ({ ref: w.ref, travel: w.travel ?? now.get(w.ref)!.travel, rt: w.rt ?? now.get(w.ref)!.rt }));
        for (const g of group(full, (w) => JSON.stringify([w.travel, w.rt]))) await c.setTravel!({ workMode: g[0]!.rt.enabled ? KEYCHRON_WORK_MODE.quickTrigger : KEYCHRON_WORK_MODE.static, press: n(g[0]!.travel), sensitivePress: n(g[0]!.rt.press), sensitiveRelease: n(g[0]!.rt.release), ...keychronKeyTarget(g.map((w) => ({ row: Math.floor(w.ref / cols), col: w.ref % cols }))) });
        await c.saveProfile!();
      },
    };
  }
  if (st.steelseries?.profile && has(c, "readAnalogProfile", "setActuation")) {
    return {
      rt: "none", travel: { min: 0.1, max: 4, step: 0.1 }, rtRange: { min: 0.1, max: 2, step: 0.1 },
      read: async () => { const s = (await c.readStatus!()) as KeyboardStatus; return (s.steelseries?.profile?.keys ?? []).flatMap((k) => (k.tenthsMm ? [{ usage: k.usage, ref: k.usage, set: { travel: k.tenthsMm / 10, rt: off } }] : [])); },
      write: async (list) => { for (const g of group(list.filter((w) => w.travel != null), (w) => String(w.travel))) await c.setActuation!(g.map((w) => w.ref), Math.round(g[0]!.travel! * 10)); },
    };
  }
  return null;
}
async function keychronNow(c: Any, unit: number, cols: number): Promise<{ ref: number; set: { travel: number; rt: RapidTrigger } }[]> {
  const p = await c.readProfile!();
  return (p.keys as { mode: number; distance: number; advancePress: number; advanceRelease: number }[][]).flatMap((row, r) => row.map((own, k) => { const s = own.mode === KEYCHRON_WORK_MODE.global ? p.global : own; return { ref: r * cols + k, set: { travel: s.distance * unit, rt: { enabled: s.mode === KEYCHRON_WORK_MODE.quickTrigger, press: s.advancePress * unit, release: s.advanceRelease * unit } } }; }));
}

/** Tuş kodlarını gerçek klavyedeki sırayla satırlara dizer; tanınmayanlar en alta eklenir. */
const ROWS: number[][] = [
  [0x29, 0x3a, 0x3b, 0x3c, 0x3d, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48],
  [0x35, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x2d, 0x2e, 0x2a, 0x49, 0x4a, 0x4b],
  [0x2b, 0x14, 0x1a, 0x08, 0x15, 0x17, 0x1c, 0x18, 0x0c, 0x12, 0x13, 0x2f, 0x30, 0x31, 0x4c, 0x4d, 0x4e],
  [0x39, 0x04, 0x16, 0x07, 0x09, 0x0a, 0x0b, 0x0d, 0x0e, 0x0f, 0x33, 0x34, 0x32, 0x28],
  [0xe1, 0x64, 0x1d, 0x1b, 0x06, 0x19, 0x05, 0x11, 0x10, 0x36, 0x37, 0x38, 0xe5, 0x52],
  [0xe0, 0xe3, 0xe2, 0x2c, 0xe6, 0xe7, 0x65, 0x5221, 0xe4, 0x50, 0x51, 0x4f],
];
export function arrange(usages: readonly number[]): number[][] {
  const own = new Set(usages.filter((u) => u > 3)), top = ROWS[0]!.slice(1, 13).some((u) => own.has(u));
  const rows = (top ? ROWS : [[0x29, ...ROWS[1]!], ...ROWS.slice(2)]).map((r) => r.filter((u) => own.has(u))), used = new Set(rows.flat()), rest = [...own].filter((u) => !used.has(u));
  while (rest.length) rows.push(rest.splice(0, 17));
  return rows.filter((r) => r.length);
}

/** Sürücülerin İngilizce ışık adları için Türkçe karşılıklar; listede yoksa özgün adı gösterilir. */
const TR: Record<string, string> = { off: "Kapalı", static: "Sabit", "constant on": "Sabit", "always on": "Sabit", breathing: "Nefes alma", breath: "Nefes alma", rainbow: "Gökkuşağı", "rainbow wave": "Gökkuşağı dalgası", "rainbow wheel": "Gökkuşağı çarkı", rainbowcycle: "Gökkuşağı döngüsü", "spectrum cycle": "Renk döngüsü", spectrum: "Renk döngüsü", "spectral cycle": "Renk döngüsü", wave: "Dalga", "horiz wave": "Yatay dalga", "vert wave": "Dikey dalga", ripple: "Halka", ripples: "Halkalar", reactive: "Basınca yanan", trigger: "Basınca yanan", trail: "İz bırakan", starlight: "Yıldız ışığı", stars: "Yıldızlar", "star twinkle": "Yıldız parıltısı", snow: "Kar", raindrop: "Yağmur damlası", "digital rain": "Dijital yağmur", vortex: "Girdap", spiral: "Sarmal", laser: "Lazer", "laser rain": "Lazer yağmuru", snake: "Yılan", neon: "Neon", aurora: "Kutup ışığı", flow: "Akan ışık", flowing: "Akan ışık", "mixed flow": "Karışık akış", waterfall: "Şelale", windmill: "Yel değirmeni", fireworks: "Havai fişek", "key firework": "Basınca havai fişek", "key ripple": "Basınca halka", "key trail": "Basınca iz", "key beam": "Basınca ışın", "solid ripple": "Tek renk halka", custom: "Özel", disco: "Disko", rotate: "Dönen", rotating: "Dönen", "center spin": "Merkezde dönen", "center spread": "Merkezden yayılan", "diag flow": "Çapraz akış", "linear grad": "Renk geçişi", colourful: "Çok renkli", glittering: "Parıltı", falling: "Düşen", scrolling: "Kayan", explode: "Patlama" };
export const effectName = (s: string): string => TR[s.replaceAll("_", " ").toLowerCase()] ?? s.replaceAll("_", " ");
/** Aynı ada düşen iki efekt karışmasın diye ikincisine numara eklenir. */
export function effectNames(list: readonly { id: string; label: string }[]): { id: string; name: string }[] {
  const seen = new Map<string, number>();
  return list.map((e) => { const name = effectName(e.label), n = (seen.get(name) ?? 0) + 1; seen.set(name, n); return { id: e.id, name: n > 1 ? `${name} ${n}` : name }; });
}
const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((n) => (n & 255).toString(16).padStart(2, "0")).join("")}`;
const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];

export interface LightBridge { state: LightingState; write(l: LightingState): Promise<void>; /** Ayarı klavyenin kalıcı belleğine yazar. */ save?(): Promise<void> }
/** Rengi ve hızı da değişebilen klavyeler. Tanınmayan sürücü için null döner; orada yalnızca mod ve parlaklık vardır. */
export async function lightBridge(raw: unknown, st: KeyboardStatus): Promise<LightBridge | null> {
  const c = raw as Any;
  const make = (o: { list: readonly { id: string; label: string }[]; id: number; color: string; brightness: number; bMax: number; speed: number; sMin?: number; sMax: number; colorIds?: readonly number[]; speedIds?: readonly number[] }, send: (id: number, color: [number, number, number], brightness: number, speed: number, recolored: boolean) => Promise<unknown>): LightBridge => {
    const fx = effectNames(o.list), pct = (n: number) => Math.round((n / o.bMax) * 100), names = (ids?: readonly number[]) => (ids ? fx.filter((f) => ids.includes(Number(f.id))).map((f) => f.name) : fx.map((f) => f.name).filter((n) => n !== "Kapalı" && n !== "Özel"));
    return {
      state: { modes: fx.map((f) => f.name), mode: fx.find((f) => Number(f.id) === o.id)?.name ?? null, color: o.color, brightness: pct(o.brightness), ...(o.bMax <= 20 ? { brightnessLevels: Array.from({ length: o.bMax + 1 }, (_, i) => pct(i)) } : {}), speed: o.speed, speeds: Array.from({ length: o.sMax - (o.sMin ?? 0) + 1 }, (_, i) => i + (o.sMin ?? 0)), colorModes: names(o.colorIds), speedModes: names(o.speedIds) },
      write: async (l) => { const f = fx.find((x) => x.name === l.mode); if (!f) throw new Error("Bu klavyede böyle bir ışık modu yok."); const color = l.color ?? o.color; await send(Number(f.id), rgb(color), Math.round(((l.brightness ?? pct(o.brightness)) / 100) * o.bMax), l.speed ?? o.speed, color.toLowerCase() !== o.color.toLowerCase()); },
    };
  };
  const list = st.lightingEffects ?? [];
  if (st.mchose?.lighting && has(c, "setLighting")) {
    const all = st.mchose.lighting, m = all.main, know = (k: "color" | "speed") => MCHOSE_ACE68_EFFECTS.filter((e) => e[k]).map((e) => e.value);
    return make({ list, id: m.effect, color: hex(m.color.r, m.color.g, m.color.b), brightness: m.brightness, bMax: 100, speed: m.speed, sMax: 4, colorIds: know("color"), speedIds: know("speed") }, (effect, [r, g, b], brightness, speed, re) => c.setLighting!(st.activeProfile ?? 0, { ...all, main: { ...m, effect, brightness, speed, color: { r, g, b }, rainbow: re ? false : m.rainbow } }));
  }
  if (st.aula?.mainLighting && has(c, "setLighting")) {
    const m = st.aula.mainLighting;
    return make({ list, id: m.mode, color: hex(m.r, m.g, m.b), brightness: m.brightness, bMax: 20, speed: m.speed, sMax: 4 }, (mode, [r, g, b], brightness, speed, re) => c.setLighting!("main", { ...m, mode, r, g, b, brightness, speed, colorful: re ? false : m.colorful }));
  }
  if (st.aulaHfd?.lighting && has(c, "setLighting")) {
    const m = st.aulaHfd.lighting;
    return make({ list, id: m.mode, color: hex(m.red, m.green, m.blue), brightness: m.brightness, bMax: 5, speed: m.speed, sMax: 5 }, (mode, [red, green, blue], brightness, speed, re) => c.setLighting!({ mode, red, green, blue, brightness, speed, ...(re ? { randomColor: false } : {}) }));
  }
  if (st.ajazz?.lighting && has(c, "setLighting")) {
    const m = st.ajazz.lighting;
    return make({ list, id: m.effect, color: m.color, brightness: m.brightness, bMax: 5, speed: m.speed, sMax: 5 }, (effect, color, brightness, speed, re) => c.setLighting!({ ...m, effect, color: hex(...color), brightness, speed, rainbow: re ? false : m.rainbow }));
  }
  if (has(c, "readLighting", "writeLighting", "writeTravelMm")) {
    const m = await c.readLighting!(); if (!m) return null;
    return make({ list, id: m.effect, color: hex(m.rgb.r, m.rgb.g, m.rgb.b), brightness: m.brightness, bMax: 4, speed: m.speed, sMax: 5 }, (effect, [r, g, b], brightness, speed, re) => c.writeLighting!({ ...m, effect, brightness, speed, rgb: { r, g, b }, dazzle: re ? false : m.dazzle }));
  }
  return null;
}

/* VIA: aynı ortak protokolü konuşan bütün klavyeler. Kanal 3 rgb_matrix, 2 rgblight, 1 tek renk arka ışık; değerler 1 parlaklık, 2 efekt, 3 hız, 4 renk (ton, doygunluk). */
const hsv = (h: number, s: number): string => { const H = (h / 255) * 6, S = s / 255, f = (n: number) => { const k = (n + H) % 6; return Math.round(255 * (1 - S * Math.max(0, Math.min(k, 4 - k, 1)))); }; return hex(f(5), f(3), f(1)); };
const toHs = (s: string): [number, number] => { const [r, g, b] = rgb(s), max = Math.max(r, g, b), d = max - Math.min(r, g, b); if (!d) return [0, 0]; const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4; return [Math.round((h / 6) * 255) & 255, Math.round((d / max) * 255)]; };
export const VIA_CHANNELS = [[3, 44], [2, 36], [1, 1]] as const;
export async function viaLight(raw: unknown, channel: number, count: number, limit?: { get(): number | undefined; set(n: number): void }): Promise<LightBridge | null> {
  const c = raw as Any, get = async (id: number, n = 1) => (await c.readCustomValue!([channel, id], n)) as number[];
  const brightness = (await get(1))[0]!, effect = (await get(2))[0]!, name = (i: number) => (i ? (channel === 1 ? "Açık" : `Mod ${i}`) : "Kapalı"), n = Math.max(Math.min(count, limit?.get() ?? count), effect);
  const speed = channel === 1 ? null : (await get(3))[0]!, hs = channel === 1 ? null : ((await get(4, 2)) as [number, number]), modes = Array.from({ length: n + 1 }, (_, i) => name(i)), now = { effect, brightness, speed, hs };
  return {
    state: { modes, mode: name(effect), brightness: Math.round((brightness / 255) * 100), color: hs && hsv(hs[0], hs[1]), speed, ...(speed != null ? { speedMax: 255 } : {}), colorTolerance: 8, hueOnly: true },
    write: async (l) => {
      // Klavyede şu an ne varsa ondan farklı olan gönderilir: renk sürüklenirken her adım tek kısa komuttur.
      const set = (id: number, v: number[]) => c.setCustomValue!([channel, id], v, false), at = modes.indexOf(l.mode ?? ""); if (at < 0) throw new Error("Bu klavyede böyle bir ışık modu yok.");
      if (at !== now.effect) {
        const put = async (v: number) => ((await c.setCustomValue!([channel, 2], [v])) as number[])[0] ?? v; now.effect = await put(at);
        // Olmayan mod istenince klavye son moduna düşer. Yazmayı hiç dinlemeyen klavyeyle karışmasın diye bir alttaki mod denenip sınır doğrulanır.
        const top = now.effect; if (top > 1 && top < at) { const works = (await put(top - 1)) === top - 1; now.effect = await put(at); if (works && now.effect === top) limit?.set(top); }
      }
      if (!at) return;
      if (l.brightness != null && l.brightness !== Math.round((now.brightness / 255) * 100)) { const v = Math.round((l.brightness / 100) * 255); await set(1, [v]); now.brightness = v; }
      if (l.speed != null && now.speed != null && l.speed !== now.speed) { await set(3, [l.speed]); now.speed = l.speed; }
      if (now.hs && l.color && l.color.toLowerCase() !== hsv(...now.hs)) { const v = toHs(l.color); if (v.join() !== now.hs.join()) { await set(4, v); now.hs = v; } }
    },
    save: async () => { await c.saveCustomChannel!(channel);
    },
  };
}
