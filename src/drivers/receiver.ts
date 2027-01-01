import type { MouseLighting, MouseStatus } from "@openmouse/protocol/drivers";
import { toHex, toRgb } from "../shared/colors";
import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import type { DongleImage, DongleScreen, Light, MouseClient, MouseState, ZoneLight } from "../shared/types";
import type { Library } from "./library";

/* Alıcı (dongle) ışığı ve ekranı. Her marka bunu ayrı bir yoldan veriyor; burada hepsi tek biçime çevrilir. */

/** Sürücü kitaplığının ışık adları → programdaki adlar. Karşılıklar birebirdir. */
const MODE: Record<string, string> = {
  Off: "Kapalı", Battery: "Pil durumu göstergesi", Static: "Sabit", Cycling: "Renk döngüsü", Wave: "Dalga", Spectrum: "Renk tayfı", Reactive: "Tıklayınca yanan",
  "Breathing random": "Rastgele renkli nefes", "Breathing single": "Nefes alma", "Breathing dual": "İki renkli nefes", Neon: "Neon", "Cycling Flash": "Renkli yanıp sönme", "YOYO Ball": "Yoyo",
  "Single Flash": "Yanıp sönme", "Breathing Loop": "Renkli nefes", "Static DPI": "DPI renginde sabit", "Breathing DPI": "DPI renginde nefes", "Single color flow": "Tek renk akış",
  Marquee: "Kayan ışık", Ring: "Halka", Buffer: "Dolup boşalan", Chase: "Kovalama",
};
const BACK = new Map(Object.entries(MODE).map(([theirs, ours]) => [ours, theirs]));
const ours = (mode: string): string => MODE[mode] ?? mode;
const theirs = (mode: string | null): string | null => (mode == null ? null : (BACK.get(mode) ?? mode));
const ZONE: Record<string, string> = {
  Receiver: "Alıcı", Logo: "Logo", "Scroll wheel": "Tekerlek", "Scroll Wheel": "Tekerlek", Wheel: "Tekerlek", Mouse: "Mouse", Base: "Taban", "Charging dock": "Şarj istasyonu",
  Underglow: "Alt ışık", "Left side": "Sol yan", "Right side": "Sağ yan", "DPI indicator": "DPI göstergesi", Primary: "Ana ışık", Front: "Ön", Back: "Arka", Middle: "Orta", Side: "Yan", All: "Tamamı", Bottom: "Alt", Top: "Üst", Left: "Sol", Right: "Sağ", Outline: "Çevre", "Click reaction": "Tıklama tepkisi",
};
const zoneName = (z: MouseLighting): string => ZONE[z.zone] ?? z.zone;

export function lightOf(l: MouseLighting): Light {
  // Rengi alan modlar iki renkli olanları da kapsar; hız yalnızca destekleyen modda gösterilir.
  const colored = [...new Set([...l.colorModes, ...l.dualColorModes])];
  return {
    modes: l.modes.map(ours),
    mode: l.mode == null ? null : ours(l.mode),
    ...(l.writeOnly ? { blind: true } : {}),
    color: l.color ?? (colored.length ? "#ffffff" : null),
    colorModes: colored.map(ours),
    ...(l.dualColorModes.length ? { color2: l.color2, dualColorModes: l.dualColorModes.map(ours) } : {}),
    brightness: l.brightness ?? null,
    ...(l.brightnessLevels ? { brightnessLevels: l.brightnessLevels } : {}),
    ...(l.brightnessModes ? { brightnessModes: l.brightnessModes.map(ours) } : {}),
    speed: l.speed,
    ...(l.speeds.length ? { speeds: l.speeds, ...(l.reactiveModes.length ? { speedModes: l.reactiveModes.map(ours) } : {}) } : {}),
  };
}
const toLibrary = (base: MouseLighting, l: Light): MouseLighting => ({
  ...base,
  mode: theirs(l.mode) as MouseLighting["mode"],
  color: l.color,
  ...(l.color2 === undefined ? {} : { color2: l.color2 }),
  brightness: l.brightness ?? base.brightness,
  speed: l.speed ?? base.speed,
});

/** Yalnızca modu olan (renksiz) alıcılar: numara → ad. */
type Codes = Readonly<Record<number, string>>;
const ATK: Codes = { 0: "Kapalı", 1: "Polling hızı", 2: "Pil durumu", 3: "Yalnızca düşük pil" };
const LUNA: Codes = { 0: "Kapalı", 2: "Dalga", 6: "Pil durumu", 11: "Diğer efekt" };
const INCOTT: Codes = { 0: "Bağlantı ve polling hızı", 1: "Pil durumu", 2: "Yalnızca düşük pil" };
const PICKED = "Seçtiğin renk";
const FINALMOUSE: Codes = { 0: "Kapalı", 1: "Pil durumu", 2: PICKED };
const FINALMOUSE_SLX: Codes = { ...FINALMOUSE, 4: "Tuş basımı (TMR)" };
/** Üç küçük ışıklı alıcıda her ışığın gösterebildiği bilgiler. */
export const LAMPS = ["Kapalı", "Bağlantı kalitesi", "Pil durumu", "Polling hızı"] as const;
function plainLight(codes: Codes, now: number): Light | null {
  const mode = codes[now];
  return mode === undefined ? null : { modes: Object.values(codes), mode, color: null };
}
const noMode = (): PlainError => new PlainError(tx("Bu alıcıda böyle bir ışık modu yok."));
function codeOf(codes: Codes, name: string | null): number {
  const hit = Object.entries(codes).find(([, text]) => text === name);
  if (!hit) throw noMode();
  return Number(hit[0]);
}

interface Way {
  read(st: MouseStatus): Light | null;
  write(l: Light, st: MouseStatus): Promise<unknown>;
}
const isReceiver = (z: MouseLighting): boolean => /^(receiver|dongle)$/i.test(z.zone);
/** Modu tek numara olan alıcı. */
const coded = (lib: Library, method: string, codes: Codes, read: (st: MouseStatus) => number | null | undefined): Way => ({
  read: (st) => {
    const now = read(st);
    return now != null && lib.has(method) ? plainLight(codes, now) : null;
  },
  write: (l) => lib.call(method, codeOf(codes, l.mode)),
});
function finalmouse(lib: Library): Way {
  const color = (st: MouseStatus): string | null => (st.finalmouseIsSlx && st.finalmouseIndicatorColor ? toHex(st.finalmouseIndicatorColor.r, st.finalmouseIndicatorColor.g, st.finalmouseIndicatorColor.b) : null);
  return {
    read: (st) => {
      if (st.finalmouseDongleLedMode == null || !lib.has("setDongleLedMode")) return null;
      const base = plainLight(st.finalmouseIsSlx ? FINALMOUSE_SLX : FINALMOUSE, st.finalmouseDongleLedMode);
      const shown = color(st);
      if (!base || !shown) return base;
      return { ...base, color: shown, colorModes: [PICKED], ...(st.finalmouseLedBrightness != null ? { brightness: Math.round((st.finalmouseLedBrightness * 100) / 255) } : {}) };
    },
    write: async (l, st) => {
      const code = codeOf(FINALMOUSE_SLX, l.mode);
      if (code !== st.finalmouseDongleLedMode) await lib.call("setDongleLedMode", code);
      const shown = color(st);
      if (shown && l.color && l.color.toLowerCase() !== shown) await lib.call("setIndicatorColor", ...toRgb(l.color));
      if (st.finalmouseIsSlx && l.brightness != null && st.finalmouseLedBrightness != null) {
        const level = Math.round((l.brightness * 255) / 100);
        if (level !== st.finalmouseLedBrightness) await lib.call("setLedBrightness", level);
      }
    },
  };
}
/** İlk cevap veren yol kullanılır; sıra ayrıntılıdan sadeye doğrudur. */
const ways = (lib: Library): Way[] => [
  {
    read: (st) => {
      const zone = st.lightingZones?.find(isReceiver);
      return zone && lib.has("setLighting") ? lightOf(zone) : null;
    },
    write: async (l, st) => {
      const zone = st.lightingZones?.find(isReceiver);
      if (!zone) throw noMode();
      return lib.call("setLighting", toLibrary(zone, l));
    },
  },
  {
    read: (st) => (st.keychronReceiver && lib.has("setKeychronReceiverLighting") ? lightOf(st.keychronReceiver.lighting) : null),
    write: async (l, st) => {
      if (!st.keychronReceiver) throw noMode();
      return lib.call("setKeychronReceiverLighting", toLibrary(st.keychronReceiver.lighting, l));
    },
  },
  coded(lib, "setLunaFuryReceiverLightMode", LUNA, (st) => st.lunafury?.receiverLightMode),
  coded(lib, "setDongleLight", ATK, (st) => st.atkDongleLight),
  finalmouse(lib),
  coded(lib, "setReceiverLed", INCOTT, (st) => st.incottReceiverLedMode),
  {
    read: (st) => (st.dongleLedEnabled != null && lib.has("setDongleLed") ? { modes: ["Kapalı", "Açık"], mode: st.dongleLedEnabled ? "Açık" : "Kapalı", color: null } : null),
    write: (l) => lib.call("setDongleLed", l.mode === "Açık"),
  },
];

const SCREEN_BYTES = 13 * 1024 * 1024;
function screenOf(st: MouseStatus, lib: Library): DongleScreen | null {
  const s = st.wlmouse?.dongleScreen;
  if (!s || !lib.has("setDongleScreenEnabled")) return null;
  return { enabled: s.enabled, home: s.defaultScreen, doubleTap: s.doubleTapEnabled, width: s.width, height: s.height, slots: 6, maxBytes: SCREEN_BYTES, fast: s.hasHighSpeedChannel };
}

export interface ReceiverPart {
  read(st: MouseStatus): Partial<MouseState>;
  writes: Partial<MouseClient>;
}
/** Durumdan alıcı ve bölge ışıklarını çıkarır, yazma işlerini aynı sürücüye bağlar. */
export function receiver(lib: Library): ReceiverPart {
  const list = ways(lib);
  let way: Way | null = null;
  let last: MouseStatus | null = null;

  const setDongleLight = async (l: Light): Promise<void> => {
    if (!way || !last) throw new PlainError(tx("Alıcının ışığı şu an okunamıyor."));
    // Yalnızca modu olan alıcıda aynı mod yeniden yazılmaz.
    const onlyMode = l.color == null && l.brightness == null;
    if (!onlyMode || way.read(last)?.mode !== l.mode) await way.write(l, last);
  };
  const setLighting = async (l: Light): Promise<void> => {
    const zones = last?.lightingZones?.filter((z) => !isReceiver(z)) ?? [];
    const base = zones.length === 1 ? zones[0] : last?.lighting;
    if (!base) throw new PlainError(tx("Mouse ışığı şu an okunamıyor."));
    await lib.call("setLighting", toLibrary(base, l));
  };
  const setZone = async (l: ZoneLight): Promise<void> => {
    const zone = last?.lightingZones?.find((z) => zoneName(z) === l.zone);
    if (!zone) throw new PlainError(tx("Mouse'ta böyle bir ışık bölgesi yok."));
    await lib.call("setLighting", toLibrary(zone, l));
  };
  const setDongleScreen = async (v: DongleScreen): Promise<void> => {
    const now = last?.wlmouse?.dongleScreen;
    if (v.enabled !== now?.enabled) await lib.call("setDongleScreenEnabled", v.enabled);
    if (v.home !== now?.defaultScreen) await lib.call("setDongleDefaultScreen", v.home);
    if (v.doubleTap !== now?.doubleTapEnabled) await lib.call("setDongleDoubleTap", v.doubleTap);
  };

  return {
    read(st) {
      last = st;
      way = list.find((w) => w.read(st)) ?? null;
      const zones = lib.has("setLighting") ? (st.lightingZones ?? []).filter((z) => !isReceiver(z)) : [];
      const [only] = zones;
      return {
        dongleLight: way?.read(st) ?? null,
        dongleScreen: screenOf(st, lib),
        dongleLamps: st.receiverLedModes && lib.has("setReceiverLedModes") ? [...st.receiverLedModes] : null,
        ...(zones.length > 1 ? { zones: zones.map((z): ZoneLight => ({ ...lightOf(z), zone: zoneName(z) })), lighting: null } : only ? { lighting: lightOf(only) } : {}),
      };
    },
    writes: {
      setDongleLight,
      ...(lib.has("setReceiverLedModes") ? { setDongleLamps: (v: number[]) => lib.call("setReceiverLedModes", v) } : {}),
      ...(lib.has("setLighting") ? { setLighting, setZone } : {}),
      ...(lib.has("setDongleScreenEnabled")
        ? {
            setDongleScreen,
            readDongleImages: (on?: (done: number) => void) => lib.call<DongleImage[]>("readDongleImages", on),
            writeDongleImages: (images: DongleImage[], on?: (done: number) => void) => lib.call("uploadDongleImages", images, on),
            clearDongleImages: () => lib.call("deleteDongleImages"),
          }
        : {}),
    },
  };
}
