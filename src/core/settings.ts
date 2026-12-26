import type { KeyboardClient, KeyboardState, LightingState, Lod, MouseClient, MouseState, SocdPair } from "./types";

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
}

const isBool = (v: unknown) => (typeof v === "boolean" ? null : "Değer açık/kapalı olmalı.");
const inList = (list: readonly number[] | undefined, unit: string) => (v: unknown) =>
  typeof v === "number" && list?.includes(v) ? null : `Bu cihaz yalnızca şu değerleri kabul eder: ${(list ?? []).join(", ")} ${unit}.`;
const COLOR = /^#[0-9a-f]{6}$/i;
const lightOk = (v: unknown, now: LightingState | null | undefined): string | null => {
  const l = v as LightingState | null;
  if (!l || typeof l !== "object" || !now) return "Işık ayarı okunamadı.";
  if (!l.mode || !now.modes.includes(l.mode)) return "Bu cihazda böyle bir ışık modu yok.";
  if (l.color != null && !COLOR.test(l.color)) return "Renk #rrggbb biçiminde olmalı.";
  if (l.brightness != null && !(l.brightness >= 0 && l.brightness <= 100)) return "Parlaklık 0 ile 100 arasında olmalı.";
  if (l.brightness != null && now.brightnessLevels && !now.brightnessLevels.includes(l.brightness)) return `Parlaklık şu değerlerden biri olmalı: ${now.brightnessLevels.join(", ")}.`;
  return null;
};
/** Işıkta yalnızca o modda anlamı olan alanlar karşılaştırılır. */
const lightEqual = (w: LightingState, g: LightingState): boolean => w.mode === g.mode && (/^(Kapalı|Off)$/.test(w.mode ?? "") || ((w.brightness == null || g.brightness == null || Math.abs(w.brightness - g.brightness) <= 1)
  && (w.color == null || g.color == null || (w.colorModes && !w.colorModes.includes(w.mode!)) || w.color.toLowerCase() === g.color.toLowerCase() || [1, 3, 5].every((i) => Math.abs(parseInt(w.color!.slice(i, i + 2), 16) - parseInt(g.color!.slice(i, i + 2), 16)) <= (g.colorTolerance ?? 0))) && (w.speed == null || g.speed == null || (!!w.speedModes && !w.speedModes.includes(w.mode!)) || w.speed === g.speed)));
const LEFT = /^(sol tık|left( click| button)?)$/i;

export interface DpiTable { stages: { x: number; y: number; color?: string }[] }
const def = <C, S>() => <V>(d: Setting<C, S, V>): Setting<C, S, V> => d;
const m = def<MouseClient, MouseState>();
const toggle = (key: "motionSync" | "angleSnapping" | "rippleControl" | "performanceMode" | "longRangeMode" | "turboMode", label: string,
  method: "setMotionSync" | "setAngleSnapping" | "setRippleControl" | "setPerformanceMode" | "setLongRangeMode" | "setTurboMode") =>
  m<boolean>({ key, label, can: (c, s) => !!c[method] && s[key] != null, read: (s) => s[key], write: (c, v) => c[method]!(v), check: isBool });

export const MOUSE_SETTINGS = {
  dpi: m<DpiTable>({
    key: "dpi", label: "DPI kademeleri",
    can: (c, s) => !!c.setDpiStages && !!s.dpiStages,
    read: (s) => s.dpiStages && { stages: s.dpiStages.map((x, i) => ({ x, y: s.dpiStagesY?.[i] ?? x, ...(s.dpiStageColors?.[i] ? { color: s.dpiStageColors[i] } : {}) })) },
    write: (c, v) => c.setDpiStages!(v.stages),
    check: (v, s) => {
      const stages = (v as DpiTable | null)?.stages, l = s.dpiLimits;
      if (!Array.isArray(stages) || !stages.length || !l) return "DPI tablosu boş.";
      if (stages.length > l.maxStages) return `En fazla ${l.maxStages} kademe olabilir.`;
      if (!l.countEditable && stages.length !== s.dpiStages?.length) return "Bu cihazda kademe sayısı değişmiyor.";
      for (const st of stages) {
        for (const n of [st?.x, st?.y]) if (!Number.isInteger(n) || n < l.min || n > l.max || (n - l.min) % l.step !== 0 && n % l.step !== 0) return `DPI ${l.min} ile ${l.max} arasında, ${l.step} adımlı olmalı.`;
        if (st.color != null && !COLOR.test(st.color)) return "Renk #rrggbb biçiminde olmalı.";
      }
      return null;
    },
  }),
  activeStage: m<number>({
    key: "activeStage", label: "Aktif kademe", can: (c, s) => !!c.setActiveDpiStage && s.activeDpiStage != null, read: (s) => s.activeDpiStage,
    write: (c, v) => c.setActiveDpiStage!(v), check: (v, s) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < (s.dpiStages?.length ?? 0) ? null : "Böyle bir kademe yok."),
  }),
  polling: m<number>({ key: "polling", label: "Polling rate", can: (c, s) => !!c.setPollingRate && s.pollingRates.length > 0, read: (s) => s.pollingRateHz, write: (c, v) => c.setPollingRate!(v), check: (v, s) => inList(s.pollingRates, "Hz")(v) }),
  performanceMode: toggle("performanceMode", "Rekabetçi sensör modu", "setPerformanceMode"),
  longRangeMode: toggle("longRangeMode", "Uzun mesafe modu", "setLongRangeMode"),
  turboMode: toggle("turboMode", "Turbo sensör modu", "setTurboMode"),
  lod: m<Lod>({ key: "lod", label: "Kaldırma mesafesi (LOD)", can: (c, s) => !!c.setLod && s.lod != null, read: (s) => s.lod, write: (c, v) => c.setLod!(v), check: (v, s) => (s.lods.includes(v as Lod) ? null : "Bu cihazda böyle bir LOD değeri yok.") }),
  debounce: m<number>({
    key: "debounce", label: "Debounce süresi", can: (c, s) => !!c.setDebounce && s.debounceMs != null, read: (s) => s.debounceMs, write: (c, v) => c.setDebounce!(v),
    check: (v, s) => (s.debounceOptions ? inList(s.debounceOptions, "ms")(v) : Number.isInteger(v) && (v as number) >= 0 && (v as number) <= (s.debounceMax ?? 20) ? null : `Debounce 0 ile ${s.debounceMax ?? 20} ms arasında olmalı.`),
  }),
  motionSync: toggle("motionSync", "Motion sync", "setMotionSync"),
  angleSnapping: toggle("angleSnapping", "Angle snapping", "setAngleSnapping"),
  rippleControl: toggle("rippleControl", "Ripple control", "setRippleControl"),
  sleep: m<number>({ key: "sleep", label: "Uyku süresi", can: (c, s) => !!c.setSleep && s.sleepSeconds != null, read: (s) => s.sleepSeconds, write: (c, v) => c.setSleep!(v), check: (v, s) => inList(s.sleepOptions, "sn")(v) }),
  buttons: m<Record<string, string>>({
    key: "buttons", label: "Tuş atamaları", can: (c, s) => !!c.setButton && !!s.buttons, read: (s) => s.buttons,
    write: async (c, v, s) => { for (const [b, a] of Object.entries(v)) if (s.buttons?.[b] !== a) await c.setButton!(b, a); },
    check: (v, s) => {
      if (!v || typeof v !== "object") return "Tuş atamaları okunamadı.";
      for (const [b, a] of Object.entries(v)) if (!(b in (s.buttons ?? {})) || !s.buttonOptions?.includes(a as string)) return `"${b}" tuşuna "${String(a)}" atanamaz.`;
      // Sol tık hiçbir tuşta kalmazsa fare kullanılamaz hâle gelir.
      if (Object.values(s.buttons ?? {}).some((a) => LEFT.test(a)) && !Object.values({ ...s.buttons, ...v }).some((a) => LEFT.test(String(a)))) return "En az bir tuş sol tık olarak kalmalı.";
      return null;
    },
  }),
  dongleLight: m<LightingState>({ key: "dongleLight", label: "Alıcı ışığı", can: (c, s) => !!c.setDongleLight && !!s.dongleLight, read: (s) => s.dongleLight, write: (c, v) => c.setDongleLight!(v), check: (v, s) => lightOk(v, s.dongleLight), equal: lightEqual }),
  lighting: m<LightingState>({ key: "lighting", label: "Mouse ışığı", can: (c, s) => !!c.setLighting && !!s.lighting, read: (s) => s.lighting, write: (c, v) => c.setLighting!(v), check: (v, s) => lightOk(v, s.lighting), equal: lightEqual }),
};

const k = def<KeyboardClient, KeyboardState>();
export const KEYBOARD_SETTINGS = {
  polling: k<number>({ key: "polling", label: "Polling / tarama hızı", can: (c, s) => !!c.setPollingRate && s.pollingRateHz != null, read: (s) => s.pollingRateHz, write: (c, v) => c.setPollingRate!(v), check: (v, s) => inList(s.pollingRates, "Hz")(v) }),
  sleep: k<number>({ key: "sleep", label: "Uyku süresi", can: (c, s) => !!c.setSleep && s.sleepSeconds != null, read: (s) => s.sleepSeconds, write: (c, v) => c.setSleep!(v), check: (v, s) => inList(s.sleepOptions, "sn")(v) }),
  deadZone: k<{ top: number; bottom: number }>({
    key: "deadZone", label: "Ölü bölge", can: (c, s) => !!c.setDeadZone && !!s.deadZone, read: (s) => s.deadZone, write: (c, v) => c.setDeadZone!(v),
    check: (v) => { const z = v as { top: number; bottom: number } | null; return z && [z.top, z.bottom].every((n) => typeof n === "number" && n >= 0 && n <= 0.5) ? null : "Ölü bölge 0,0 ile 0,5 mm arasında olmalı."; },
  }),
  gameMode: k<boolean>({ key: "gameMode", label: "Oyun modu", can: (c, s) => !!c.setGameMode && s.gameMode != null, read: (s) => s.gameMode, write: (c, v) => c.setGameMode!(v), check: isBool }),
  light: k<NonNullable<KeyboardState["light"]>>({ key: "light", label: "Aydınlatma", can: (c, s) => !!c.setLight && !!s.light, read: (s) => s.light, write: (c, v) => c.setLight!(v), check: (v, s) => lightOk(v, s.light), equal: lightEqual }),
  socd: k<SocdPair[]>({
    key: "socd", label: "SOCD / Snap Tap", can: (c, s) => !!c.setSocd && !!s.socd, read: (s) => s.socd, write: (c, v) => c.setSocd!(v),
    check: (v) => {
      if (!Array.isArray(v)) return "SOCD listesi okunamadı.";
      const used = new Set<string>();
      for (const p of v as SocdPair[]) {
        if (!p || !/^\d+:\d+$/.test(p.a) || !/^\d+:\d+$/.test(p.b) || p.a === p.b || !["last", "neutral", "first"].includes(p.mode)) return "SOCD çifti geçersiz.";
        if (used.has(p.a) || used.has(p.b)) return "Bir tuş yalnızca tek bir çiftte olabilir.";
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
