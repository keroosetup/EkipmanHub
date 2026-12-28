import { tx } from "./dil";
import type { DongleScreen, KeyboardClient, KeyboardState, LightingState, Lod, MouseClient, MouseState, SocdPair, ZoneLight } from "./types";

/** Bir ayarın tek tanımı: arayüz, doğrulama ve profil yedekleme aynı tanımı kullanır. */
export interface Setting<C, S, V = unknown> {
  key: string; label: string;
  can(client: C, state: S): boolean;
  read(state: S): V | null | undefined;
  write(client: C, value: V, state: S): Promise<unknown>;
  /** Yazmadan önce sınır denetimi; sorun yoksa null döner. */
  check(value: unknown, state: S): string | null;
  /** Geri okunan değerin yazılanla aynı sayılması; verilmezse birebir karşılaştırılır. */
  equal?(wrote: V, got: V): boolean;
  /** Cihaz istenenden farklı bir değer seçtiyse bunun nedeni; bilinmiyorsa null. */
  explain?(wrote: V, got: V): string | null;
  /** Yazdıktan sonra yalnızca bu ayarı geri okur; verilmezse bütün durum okunur. */
  refresh?(client: C, state: S): Promise<S>;
  /** Arka arkaya gelen değişikliklerden yalnızca sonuncusu yazılır. */
  latest?: boolean;
}

const isBool = (v: unknown) => (typeof v === "boolean" ? null : tx("Değer açık/kapalı olmalı."));
const inList = (list: readonly number[] | undefined, unit: string) => (v: unknown) =>
  typeof v === "number" && list?.includes(v) ? null : tx("Bu cihaz yalnızca şu değerleri kabul eder: {0} {1}.", (list ?? []).join(", "), unit);
const COLOR = /^#[0-9a-f]{6}$/i;
const lightOk = (v: unknown, now: LightingState | null | undefined): string | null => {
  const l = v as LightingState | null;
  if (!l || typeof l !== "object" || !now) return tx("Işık ayarı okunamadı.");
  if (!l.mode || !now.modes.includes(l.mode)) return tx("Bu cihazda böyle bir ışık modu yok.");
  if (l.color != null && !COLOR.test(l.color)) return tx("Renk #rrggbb biçiminde olmalı.");
  if (l.color2 != null && !COLOR.test(l.color2)) return tx("Renk #rrggbb biçiminde olmalı.");
  if (l.brightness != null && !(l.brightness >= 0 && l.brightness <= 100)) return tx("Parlaklık 0 ile 100 arasında olmalı.");
  if (l.brightness != null && now.brightnessLevels && !now.brightnessLevels.includes(l.brightness)) return tx("Parlaklık şu değerlerden biri olmalı: {0}.", now.brightnessLevels.join(", "));
  return null;
};
/** Rengin en parlak hali: yalnızca tonu tutan klavye koyu rengi böyle bildirir. */
export const brightest = (c: string): string => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), top = Math.max(...v); return top ? `#${v.map((n) => Math.round((n * 255) / top).toString(16).padStart(2, "0")).join("")}` : "#ffffff"; };
/** Işıkta yalnızca o modda anlamı olan alanlar karşılaştırılır. */
const lightEqual = (asked: LightingState, g: LightingState): boolean => { const w = g.hueOnly && asked.color ? { ...asked, color: brightest(asked.color) } : asked; return w.mode === g.mode && (/^(Kapalı|Off)$/.test(w.mode ?? "") || ((w.brightness == null || g.brightness == null || (!!w.brightnessModes && !w.brightnessModes.includes(w.mode!)) || Math.abs(w.brightness - g.brightness) <= (g.hueOnly ? 3 : 1))
  && (w.color == null || g.color == null || (w.colorModes && !w.colorModes.includes(w.mode!)) || w.color.toLowerCase() === g.color.toLowerCase() || [1, 3, 5].every((i) => Math.abs(parseInt(w.color!.slice(i, i + 2), 16) - parseInt(g.color!.slice(i, i + 2), 16)) <= (g.colorTolerance ?? 0))) && (w.color2 == null || g.color2 == null || !w.dualColorModes?.includes(w.mode!) || w.color2.toLowerCase() === g.color2.toLowerCase()) && (w.speed == null || g.speed == null || (!!w.speedModes && !w.speedModes.includes(w.mode!)) || Math.abs(w.speed - g.speed) <= (g.hueOnly ? 8 : 0)))); };
/** Klavyenin kendi sınırı hata değildir: ne yaptığı düz bir cümleyle söylenir. */
const lightNote = (w: LightingState, g: LightingState): string | null => (w.mode && !g.modes.includes(w.mode) ? tx("Bu klavyede {0} ışık modu var, liste buna göre düzeltildi.", g.modes.length - 1)
  : g.brightness != null && w.brightness != null && lightEqual({ ...w, brightness: g.brightness }, g) ? tx("Klavye parlaklığı %{0} olarak ayarladı.", g.brightness) : null);
const LEFT = /^(sol tık|left( click| button)?)$/i;

export interface DpiTable { stages: { x: number; y: number; color?: string }[] }
const def = <C, S>() => <V>(d: Setting<C, S, V>): Setting<C, S, V> => d;
const m = def<MouseClient, MouseState>();
const toggle = (key: "motionSync" | "angleSnapping" | "rippleControl" | "performanceMode" | "longRangeMode" | "turboMode", label: string,
  method: "setMotionSync" | "setAngleSnapping" | "setRippleControl" | "setPerformanceMode" | "setLongRangeMode" | "setTurboMode") =>
  m<boolean>({ key, label, can: (c, s) => !!c[method] && s[key] != null, read: (s) => s[key], write: (c, v) => c[method]!(v), check: isBool });

export const MOUSE_SETTINGS = {
  dpi: m<DpiTable>({
    key: "dpi", label: tx("DPI kademeleri"),
    can: (c, s) => !!c.setDpiStages && !!s.dpiStages,
    read: (s) => s.dpiStages && { stages: s.dpiStages.map((x, i) => ({ x, y: s.dpiStagesY?.[i] ?? x, ...(s.dpiStageColors?.[i] ? { color: s.dpiStageColors[i] } : {}) })) },
    write: (c, v) => c.setDpiStages!(v.stages),
    check: (v, s) => {
      const stages = (v as DpiTable | null)?.stages, l = s.dpiLimits;
      if (!Array.isArray(stages) || !stages.length || !l) return tx("DPI tablosu boş.");
      if (stages.length > l.maxStages) return tx("En fazla {0} kademe olabilir.", l.maxStages);
      if (!l.countEditable && stages.length !== s.dpiStages?.length) return tx("Bu cihazda kademe sayısı değişmiyor.");
      for (const st of stages) {
        for (const n of [st?.x, st?.y]) if (!Number.isInteger(n) || n < l.min || n > l.max || (n - l.min) % l.step !== 0 && n % l.step !== 0) return tx("DPI {0} ile {1} arasında, {2} adımlı olmalı.", l.min, l.max, l.step);
        if (st.color != null && !COLOR.test(st.color)) return tx("Renk #rrggbb biçiminde olmalı.");
      }
      return null;
    },
  }),
  activeStage: m<number>({
    key: "activeStage", label: tx("Aktif kademe"), can: (c, s) => !!c.setActiveDpiStage && s.activeDpiStage != null, read: (s) => s.activeDpiStage,
    write: (c, v) => c.setActiveDpiStage!(v), check: (v, s) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < (s.dpiStages?.length ?? 0) ? null : tx("Böyle bir kademe yok.")),
  }),
  polling: m<number>({ key: "polling", label: tx("Polling rate"), can: (c, s) => !!c.setPollingRate && s.pollingRates.length > 0, read: (s) => s.pollingRateHz, write: (c, v) => c.setPollingRate!(v), check: (v, s) => inList(s.pollingRates, "Hz")(v) }),
  performanceMode: toggle("performanceMode", tx("Rekabetçi sensör modu"), "setPerformanceMode"),
  longRangeMode: toggle("longRangeMode", tx("Uzun mesafe modu"), "setLongRangeMode"),
  turboMode: toggle("turboMode", tx("Turbo sensör modu"), "setTurboMode"),
  lod: m<Lod>({ key: "lod", label: tx("Kaldırma mesafesi (LOD)"), can: (c, s) => !!c.setLod && s.lod != null, read: (s) => s.lod, write: (c, v) => c.setLod!(v), check: (v, s) => (s.lods.includes(v as Lod) ? null : tx("Bu cihazda böyle bir LOD değeri yok.")) }),
  debounce: m<number>({
    key: "debounce", label: tx("Debounce süresi"), can: (c, s) => !!c.setDebounce && s.debounceMs != null, read: (s) => s.debounceMs, write: (c, v) => c.setDebounce!(v),
    check: (v, s) => (s.debounceOptions ? inList(s.debounceOptions, "ms")(v) : Number.isInteger(v) && (v as number) >= 0 && (v as number) <= (s.debounceMax ?? 20) ? null : tx("Debounce 0 ile {0} ms arasında olmalı.", s.debounceMax ?? 20)),
  }),
  motionSync: toggle("motionSync", tx("Motion sync"), "setMotionSync"),
  angleSnapping: toggle("angleSnapping", tx("Angle snapping"), "setAngleSnapping"),
  rippleControl: toggle("rippleControl", tx("Ripple control"), "setRippleControl"),
  sleep: m<number>({ key: "sleep", label: tx("Uyku süresi"), can: (c, s) => !!c.setSleep && s.sleepSeconds != null, read: (s) => s.sleepSeconds, write: (c, v) => c.setSleep!(v), check: (v, s) => inList(s.sleepOptions, tx("sn"))(v) }),
  buttons: m<Record<string, string>>({
    key: "buttons", label: tx("Tuş atamaları"), can: (c, s) => !!c.setButton && !!s.buttons, read: (s) => s.buttons,
    write: async (c, v, s) => { for (const [b, a] of Object.entries(v)) if (s.buttons?.[b] !== a) await c.setButton!(b, a); },
    check: (v, s) => {
      if (!v || typeof v !== "object") return tx("Tuş atamaları okunamadı.");
      for (const [b, a] of Object.entries(v)) if (!(b in (s.buttons ?? {})) || !s.buttonOptions?.includes(a as string)) return tx("\"{0}\" tuşuna \"{1}\" atanamaz.", b, String(a));
      // Sol tık hiçbir tuşta kalmazsa fare kullanılamaz hâle gelir.
      if (Object.values(s.buttons ?? {}).some((a) => LEFT.test(a)) && !Object.values({ ...s.buttons, ...v }).some((a) => LEFT.test(String(a)))) return tx("En az bir tuş sol tık olarak kalmalı.");
      return null;
    },
  }),
  dongleLight: m<LightingState>({ key: "dongleLight", label: tx("Alıcı ışığı"), can: (c, s) => !!c.setDongleLight && !!s.dongleLight, read: (s) => s.dongleLight, write: (c, v) => c.setDongleLight!(v), check: (v, s) => lightOk(v, s.dongleLight), equal: lightEqual, latest: true }),
  lighting: m<LightingState>({ key: "lighting", label: tx("Mouse ışığı"), can: (c, s) => !!c.setLighting && !!s.lighting, read: (s) => s.lighting, write: (c, v) => c.setLighting!(v), check: (v, s) => lightOk(v, s.lighting), equal: lightEqual, latest: true }),
  // Yalnızca değişen bölgeler verilir; profil geri yüklenirken hepsi birden gelir.
  zones: m<ZoneLight[]>({
    key: "zones", label: tx("Mouse ışığı"), can: (c, s) => !!c.setZone && !!s.zones?.length, read: (s) => s.zones,
    write: async (c, v, s) => { for (const z of v) { const now = s.zones!.find((x) => x.zone === z.zone)!; if (z.mode && (now.blind || !lightEqual(z, now))) await c.setZone!(z); } },
    check: (v, s) => { if (!Array.isArray(v) || !v.length) return tx("Işık ayarı okunamadı."); for (const z of v as ZoneLight[]) { const now = s.zones?.find((x) => x.zone === z?.zone); if (now?.blind && z.mode == null) continue; const bad = lightOk(z, now); if (bad) return bad; } return null; },
    equal: (w, g) => w.every((z) => { const now = g.find((x) => x.zone === z.zone); return !!now && (z.mode == null || lightEqual(z, now)); }),
  }),
  dongleLamps: m<number[]>({ key: "dongleLamps", label: tx("Alıcı ışıkları"), can: (c, s) => !!c.setDongleLamps && !!s.dongleLamps, read: (s) => s.dongleLamps, write: (c, v) => c.setDongleLamps!(v), check: (v, s) => (Array.isArray(v) && v.length === s.dongleLamps?.length && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 3) ? null : tx("Işık ayarı okunamadı.")) }),
  dongleScreen: m<DongleScreen>({ key: "dongleScreen", label: tx("Alıcı ekranı"), can: (c, s) => !!c.setDongleScreen && !!s.dongleScreen, read: (s) => s.dongleScreen, write: (c, v) => c.setDongleScreen!(v), check: (v) => { const d = v as DongleScreen | null; return d && typeof d.enabled === "boolean" && typeof d.doubleTap === "boolean" && ["mouse-stats", "usb-monitor", "media"].includes(d.home) ? null : tx("Ekran ayarı okunamadı."); }, equal: (w, g) => w.enabled === g.enabled && w.home === g.home && w.doubleTap === g.doubleTap }),
};

const k = def<KeyboardClient, KeyboardState>();
export const KEYBOARD_SETTINGS = {
  polling: k<number>({ key: "polling", label: tx("Polling / tarama hızı"), can: (c, s) => !!c.setPollingRate && s.pollingRateHz != null, read: (s) => s.pollingRateHz, write: (c, v) => c.setPollingRate!(v), check: (v, s) => inList(s.pollingRates, "Hz")(v) }),
  sleep: k<number>({ key: "sleep", label: tx("Uyku süresi"), can: (c, s) => !!c.setSleep && s.sleepSeconds != null, read: (s) => s.sleepSeconds, write: (c, v) => c.setSleep!(v), check: (v, s) => inList(s.sleepOptions, tx("sn"))(v) }),
  deadZone: k<{ top: number; bottom: number }>({
    key: "deadZone", label: tx("Ölü bölge"), can: (c, s) => !!c.setDeadZone && !!s.deadZone, read: (s) => s.deadZone, write: (c, v) => c.setDeadZone!(v),
    check: (v) => { const z = v as { top: number; bottom: number } | null; return z && [z.top, z.bottom].every((n) => typeof n === "number" && n >= 0 && n <= 0.5) ? null : tx("Ölü bölge 0,0 ile 0,5 mm arasında olmalı."); },
  }),
  gameMode: k<boolean>({ key: "gameMode", label: tx("Oyun modu"), can: (c, s) => !!c.setGameMode && s.gameMode != null, read: (s) => s.gameMode, write: (c, v) => c.setGameMode!(v), check: isBool }),
  light: k<NonNullable<KeyboardState["light"]>>({ key: "light", label: tx("Aydınlatma"), can: (c, s) => !!c.setLight && !!s.light, read: (s) => s.light, write: (c, v) => c.setLight!(v), check: (v, s) => lightOk(v, s.light), equal: lightEqual, explain: lightNote, latest: true, refresh: async (c, s) => (c.readLight ? { ...s, light: await c.readLight() } : c.readStatus()) }),
  socd: k<SocdPair[]>({
    key: "socd", label: "SOCD / Snap Tap", can: (c, s) => !!c.setSocd && !!s.socd, read: (s) => s.socd, write: (c, v) => c.setSocd!(v),
    check: (v) => {
      if (!Array.isArray(v)) return tx("SOCD listesi okunamadı.");
      const used = new Set<string>();
      for (const p of v as SocdPair[]) {
        if (!p || !/^\d+:\d+$/.test(p.a) || !/^\d+:\d+$/.test(p.b) || p.a === p.b || !["last", "neutral", "first"].includes(p.mode)) return tx("SOCD çifti geçersiz.");
        if (used.has(p.a) || used.has(p.b)) return tx("Bir tuş yalnızca tek bir çiftte olabilir.");
        used.add(p.a).add(p.b);
      }
      return null;
    },
  }),
};
export type MouseSettingKey = keyof typeof MOUSE_SETTINGS;
export type KeyboardSettingKey = keyof typeof KEYBOARD_SETTINGS;

/** Anahtar sırasından bağımsız, kayan nokta payı olan karşılaştırma. */
export function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  if (typeof a === "string" && typeof b === "string") return a === b || (COLOR.test(a) && a.toLowerCase() === b.toLowerCase());
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a).filter((x) => (a as never)[x] !== undefined), kb = Object.keys(b).filter((x) => (b as never)[x] !== undefined);
    return ka.length === kb.length && ka.every((x) => same((a as never)[x], (b as never)[x]));
  }
  return a === b;
}
