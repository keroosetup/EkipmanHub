import type { MouseLighting, MouseStatus } from "@openmouse/protocol/drivers";
import type { DongleImage, DongleScreen, LightingState, MouseClient, MouseState, ZoneLight } from "../core/types";

/* Alıcı (dongle) ışığı ve ekranı. Her marka bunu ayrı bir yoldan veriyor; burada hepsi tek biçime çevrilir. */
type Any = Record<string, (...a: unknown[]) => Promise<unknown>>;
const has = (c: Any, m: string) => typeof c[m] === "function";
/** Sürücü kitaplığının ışık adları → programdaki adlar. Karşılıklar birebirdir. */
const MODE: Record<string, string> = {
  Off: "Kapalı", Battery: "Pil durumu göstergesi", Static: "Sabit", Cycling: "Renk döngüsü", Wave: "Dalga", Spectrum: "Renk tayfı", Reactive: "Tıklayınca yanan", "Breathing random": "Rastgele renkli nefes", "Breathing single": "Nefes alma", "Breathing dual": "İki renkli nefes",
  Neon: "Neon", "Cycling Flash": "Renkli yanıp sönme", "YOYO Ball": "Yoyo", "Single Flash": "Yanıp sönme", "Breathing Loop": "Renkli nefes", "Static DPI": "DPI renginde sabit", "Breathing DPI": "DPI renginde nefes", "Single color flow": "Tek renk akış", Marquee: "Kayan ışık", Ring: "Halka", Buffer: "Dolup boşalan", Chase: "Kovalama",
};
const BACK = Object.fromEntries(Object.entries(MODE).map(([a, b]) => [b, a]));
const tr = (m: string) => MODE[m] ?? m, en = (m: string | null) => (m == null ? null : BACK[m] ?? m), names = (l: readonly string[]) => l.map(tr);
const ZONE: Record<string, string> = { Receiver: "Alıcı", Logo: "Logo", "Scroll wheel": "Tekerlek", "Scroll Wheel": "Tekerlek", Wheel: "Tekerlek", Mouse: "Mouse", Base: "Taban", "Charging dock": "Şarj istasyonu", Underglow: "Alt ışık", "Left side": "Sol yan", "Right side": "Sağ yan", "DPI indicator": "DPI göstergesi", Primary: "Ana ışık", Front: "Ön", Back: "Arka", Middle: "Orta", Side: "Yan", All: "Tamamı" };

export const lightOf = (l: MouseLighting): LightingState => {
  // Rengi alan modlar iki renkli olanları da kapsar; hız yalnızca destekleyen modda gösterilir.
  const colored = [...new Set([...l.colorModes, ...l.dualColorModes])];
  return { modes: names(l.modes), mode: l.mode == null ? null : tr(l.mode), ...(l.writeOnly ? { blind: true } : {}), color: l.color ?? (colored.length ? "#ffffff" : null), colorModes: names(colored), ...(l.dualColorModes.length ? { color2: l.color2, dualColorModes: names(l.dualColorModes) } : {}),
    brightness: l.brightness ?? null, ...(l.brightnessLevels ? { brightnessLevels: l.brightnessLevels } : {}), ...(l.brightnessModes ? { brightnessModes: names(l.brightnessModes) } : {}), speed: l.speed, ...(l.speeds.length ? { speeds: l.speeds, ...(l.reactiveModes.length ? { speedModes: names(l.reactiveModes) } : {}) } : {}) };
};
const toDriver = (base: MouseLighting, l: LightingState): MouseLighting => ({ ...base, mode: en(l.mode) as MouseLighting["mode"], color: l.color, ...(l.color2 !== undefined ? { color2: l.color2 } : {}), brightness: l.brightness ?? base.brightness, speed: l.speed ?? base.speed });

/** Yalnızca modu olan (renksiz) alıcılar: numara → ad. */
const ATK: Record<number, string> = { 0: "Kapalı", 1: "Polling hızı", 2: "Pil durumu", 3: "Yalnızca düşük pil" };
const LUNA: Record<number, string> = { 0: "Kapalı", 2: "Dalga", 6: "Pil durumu", 11: "Diğer efekt" };
const INCOTT: Record<number, string> = { 0: "Bağlantı ve polling hızı", 1: "Pil durumu", 2: "Yalnızca düşük pil" };
const FINAL: Record<number, string> = { 0: "Kapalı", 1: "Pil durumu", 2: "Seçtiğin renk" };
const TMR = 4, TMR_NAME = "Tuş basımı (TMR)";
export const LAMPS = ["Kapalı", "Bağlantı kalitesi", "Pil durumu", "Polling hızı"] as const;
const plain = (table: Record<number, string>, now: number): LightingState | null => (table[now] ? { modes: Object.values(table), mode: table[now]!, color: null } : null);
const codeOf = (table: Record<number, string>, name: string | null) => { const k = Object.keys(table).find((x) => table[Number(x)] === name); if (k == null) throw new Error("Bu alıcıda böyle bir ışık modu yok."); return Number(k); };
const hex = (c: { r: number; g: number; b: number }) => `#${[c.r, c.g, c.b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
const onlyMode = async (now: LightingState | null, l: LightingState, write: () => Promise<unknown>) => { if (now?.mode !== l.mode) await write(); };

interface Way { read(st: MouseStatus): LightingState | null; write(l: LightingState, st: MouseStatus): Promise<unknown> }
const isReceiver = (z: MouseLighting) => /^(receiver|dongle)$/i.test(z.zone);
/** İlk cevap veren yol kullanılır; sıra ayrıntılıdan sadeye doğrudur. */
const ways = (c: Any): Way[] => [
  { read: (st) => { const z = st.lightingZones?.find(isReceiver); return z && has(c, "setLighting") ? lightOf(z) : null; }, write: (l, st) => c.setLighting!(toDriver(st.lightingZones!.find(isReceiver)!, l)) },
  { read: (st) => (st.keychronReceiver && has(c, "setKeychronReceiverLighting") ? lightOf(st.keychronReceiver.lighting) : null), write: (l, st) => c.setKeychronReceiverLighting!(toDriver(st.keychronReceiver!.lighting, l)) },
  { read: (st) => (st.lunafury?.receiverLightMode != null && has(c, "setLunaFuryReceiverLightMode") ? plain(LUNA, st.lunafury.receiverLightMode) : null), write: (l) => c.setLunaFuryReceiverLightMode!(codeOf(LUNA, l.mode)) },
  { read: (st) => (st.atkDongleLight != null && has(c, "setDongleLight") ? plain(ATK, st.atkDongleLight) : null), write: (l) => c.setDongleLight!(codeOf(ATK, l.mode)) },
  { read: (st) => {
      if (st.finalmouseDongleLedMode == null || !has(c, "setDongleLedMode")) return null;
      const slx = !!st.finalmouseIsSlx, table = slx ? { ...FINAL, [TMR]: TMR_NAME } : FINAL, base = plain(table, st.finalmouseDongleLedMode); if (!base) return null;
      return slx && st.finalmouseIndicatorColor ? { ...base, color: hex(st.finalmouseIndicatorColor), colorModes: [FINAL[2]!], ...(st.finalmouseLedBrightness != null ? { brightness: Math.round((st.finalmouseLedBrightness * 100) / 255) } : {}) } : base;
    }, write: async (l, st) => {
      const table = { ...FINAL, [TMR]: TMR_NAME }, code = codeOf(table, l.mode); if (code !== st.finalmouseDongleLedMode) await c.setDongleLedMode!(code);
      if (st.finalmouseIsSlx && st.finalmouseIndicatorColor && l.color && l.color.toLowerCase() !== hex(st.finalmouseIndicatorColor)) await c.setIndicatorColor!(...[1, 3, 5].map((i) => parseInt(l.color!.slice(i, i + 2), 16)));
      if (st.finalmouseIsSlx && l.brightness != null && st.finalmouseLedBrightness != null) { const n = Math.round((l.brightness * 255) / 100); if (n !== st.finalmouseLedBrightness) await c.setLedBrightness!(n); }
    } },
  { read: (st) => (st.incottReceiverLedMode != null && has(c, "setReceiverLed") ? plain(INCOTT, st.incottReceiverLedMode) : null), write: (l) => c.setReceiverLed!(codeOf(INCOTT, l.mode)) },
  { read: (st) => (st.dongleLedEnabled != null && has(c, "setDongleLed") ? { modes: ["Kapalı", "Açık"], mode: st.dongleLedEnabled ? "Açık" : "Kapalı", color: null } : null), write: (l) => c.setDongleLed!(l.mode === "Açık") },
];

const screenOf = (st: MouseStatus, c: Any): DongleScreen | null => { const s = st.wlmouse?.dongleScreen; return s && has(c, "setDongleScreenEnabled") ? { enabled: s.enabled, home: s.defaultScreen, doubleTap: s.doubleTapEnabled, width: s.width, height: s.height, slots: 6, maxBytes: 13 * 1024 * 1024, fast: s.hasHighSpeedChannel } : null; };

/** Durumdan alıcı ve bölge ışıklarını çıkarır, yazma işlerini aynı sürücüye bağlar. */
export function receiver(raw: unknown) {
  const c = raw as Any, list = ways(c); let way: Way | null = null, last: MouseStatus | null = null;
  return {
    read(st: MouseStatus): Partial<MouseState> {
      last = st; way = list.find((w) => w.read(st)) ?? null;
      const zones = (st.lightingZones ?? []).filter((z) => !isReceiver(z));
      return {
        dongleLight: way?.read(st) ?? null, dongleScreen: screenOf(st, c),
        dongleLamps: st.receiverLedModes && has(c, "setReceiverLedModes") ? [...st.receiverLedModes] : null,
        ...(zones.length > 1 && has(c, "setLighting") ? { zones: zones.map((z): ZoneLight => ({ ...lightOf(z), zone: ZONE[z.zone] ?? z.zone })), lighting: null } : zones.length === 1 && has(c, "setLighting") ? { lighting: lightOf(zones[0]!) } : {}),
      };
    },
    writes(): Partial<MouseClient> {
      return {
        setDongleLight: async (l) => { if (!way || !last) throw new Error("Alıcının ışığı şu an okunamıyor."); const w = way, st = last, now = w.read(st); if (l.color == null && l.brightness == null) await onlyMode(now, l, () => w.write(l, st)); else await w.write(l, st); },
        ...(has(c, "setReceiverLedModes") ? { setDongleLamps: (v: number[]) => c.setReceiverLedModes!(v) } : {}),
        ...(has(c, "setLighting") ? {
          setLighting: (l: LightingState) => { const z = last?.lightingZones?.filter((x) => !isReceiver(x)) ?? [], base = z.length === 1 ? z[0]! : last?.lighting; if (!base) throw new Error("Mouse ışığı şu an okunamıyor."); return c.setLighting!(toDriver(base, l)); },
          setZone: (l: ZoneLight) => { const z = last?.lightingZones?.find((x) => (ZONE[x.zone] ?? x.zone) === l.zone); if (!z) throw new Error("Mouse'ta böyle bir ışık bölgesi yok."); return c.setLighting!(toDriver(z, l)); },
        } : {}),
        ...(has(c, "setDongleScreenEnabled") ? {
          setDongleScreen: async (v) => { const now = last?.wlmouse?.dongleScreen; if (v.enabled !== now?.enabled) await c.setDongleScreenEnabled!(v.enabled); if (v.home !== now?.defaultScreen) await c.setDongleDefaultScreen!(v.home); if (v.doubleTap !== now?.doubleTapEnabled) await c.setDongleDoubleTap!(v.doubleTap); },
          readDongleImages: (on) => c.readDongleImages!(on) as Promise<DongleImage[]>, writeDongleImages: (images, on) => c.uploadDongleImages!(images, on), clearDongleImages: () => c.deleteDongleImages!(),
        } satisfies Partial<MouseClient> : {}),
      };
    },
  };
}
