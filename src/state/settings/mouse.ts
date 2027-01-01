import { COLOR } from "../../shared/colors";
import { tx } from "../../shared/i18n";
import { isDict } from "../../shared/parse";
import type { DongleScreen, DpiStage, Light, Lod, MouseClient, MouseState, ZoneLight } from "../../shared/types";
import { checkLight, fitLight, sameLight } from "./light";
import { checkFlag, checkIn, restoreIn, restoreWith, same, type Restored, type Setting } from "./setting";

type M<V> = Setting<MouseClient, MouseState, V>;
const def = <V>(d: M<V>): M<V> => d;

type Flag = "motionSync" | "angleSnapping" | "rippleControl" | "performanceMode" | "longRangeMode" | "turboMode";
const FLAG_WRITERS = {
  motionSync: "setMotionSync",
  angleSnapping: "setAngleSnapping",
  rippleControl: "setRippleControl",
  performanceMode: "setPerformanceMode",
  longRangeMode: "setLongRangeMode",
  turboMode: "setTurboMode",
} as const satisfies Record<Flag, keyof MouseClient>;
const flag = (key: Flag, label: string): M<boolean> => ({
  key,
  label,
  can: (c, s) => !!c[FLAG_WRITERS[key]] && s[key] != null,
  read: (s) => s[key],
  write: async (c, v) => c[FLAG_WRITERS[key]]?.(v),
  check: checkFlag,
});

export interface DpiTable {
  stages: DpiStage[];
  /** Cihaz DPI'ı yuvarlıyorsa geri okunanın ne kadar farklı olabileceği. */
  near?: number;
}
function readDpi(s: MouseState): DpiTable | undefined {
  if (!s.dpiStages) return undefined;
  return {
    stages: s.dpiStages.map((x, i) => {
      const color = s.dpiStageColors?.[i];
      return { x, y: s.dpiStagesY?.[i] ?? x, ...(color ? { color } : {}) };
    }),
    ...(s.dpiLimits?.near ? { near: s.dpiLimits.near } : {}),
  };
}
function sameDpi(wrote: DpiTable, got: DpiTable): boolean {
  const { near = 0 } = got;
  return same(wrote.stages, got.stages) || (near > 0 && wrote.stages.length === got.stages.length && wrote.stages.every((x, i) => Math.abs(x.x - (got.stages[i]?.x ?? Infinity)) <= near));
}
/** Yuvarlanmış DPI (990) yedekten dönerken cihazın adımına oturtulur. */
function restoreDpi(v: unknown, s: MouseState): Restored<DpiTable> | null {
  const limits = s.dpiLimits;
  if (!isDict(v) || !Array.isArray(v.stages) || !limits?.near) return isDict(v) ? { value: v as unknown as DpiTable } : null;
  const { min, max, step } = limits;
  const fit = (n: unknown): number => Math.min(max, Math.max(min, Math.round(Number(n) / step) * step));
  return { value: { stages: (v.stages as DpiStage[]).map((x) => ({ ...x, x: fit(x.x), y: fit(x.y) })) } };
}
function checkDpi(v: unknown, s: MouseState): string | null {
  const stages: unknown = isDict(v) ? v.stages : null;
  const limits = s.dpiLimits;
  if (!Array.isArray(stages) || !stages.length || !limits) return tx("DPI tablosu boş.");
  if (stages.length > limits.maxStages) return tx("En fazla {0} kademe olabilir.", limits.maxStages);
  if (!limits.countEditable && stages.length !== s.dpiStages?.length) return tx("Bu cihazda kademe sayısı değişmiyor.");
  const { min, max, step } = limits;
  const good = (n: unknown): boolean => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max && ((n - min) % step === 0 || n % step === 0);
  for (const stage of stages as unknown[]) {
    if (!isDict(stage) || !good(stage.x) || !good(stage.y)) return tx("DPI {0} ile {1} arasında, {2} adımlı olmalı.", min, max, step);
    if (stage.color != null && !(typeof stage.color === "string" && COLOR.test(stage.color))) return tx("Renk #rrggbb biçiminde olmalı.");
  }
  return null;
}

const LEFT = /^(sol tık|left( click| button)?)$/i;
function checkButtons(v: unknown, s: MouseState): string | null {
  if (!isDict(v)) return tx("Tuş atamaları okunamadı.");
  const now = s.buttons ?? {};
  for (const [button, action] of Object.entries(v)) {
    if (!(button in now) || typeof action !== "string" || !s.buttonOptions?.includes(action)) return tx('"{0}" tuşuna "{1}" atanamaz.', button, String(action));
  }
  // Sol tık hiçbir tuşta kalmazsa mouse kullanılamaz hâle gelir.
  const had = Object.values(now).some((a) => LEFT.test(a));
  const keeps = Object.values({ ...now, ...v }).some((a) => LEFT.test(String(a)));
  return had && !keeps ? tx("En az bir tuş sol tık olarak kalmalı.") : null;
}
async function writeButtons(c: MouseClient, v: Record<string, string>, s: MouseState): Promise<void> {
  // Sol tık önce yerine konur: sol ve sağ tuş yer değiştirirken mouse bir an bile sol tıksız kalmaz, yoksa sürücü reddediyor.
  const list = Object.entries(v).sort(([, a], [, b]) => Number(LEFT.test(b)) - Number(LEFT.test(a)));
  for (const [button, action] of list) if (s.buttons?.[button] !== action) await c.setButton?.(button, action);
}
/** Üreticinin programıyla atanmış makro veya kısayol buradan yazılamaz; öteki tuşlar yine de geri döner. */
function restoreButtons(v: unknown, s: MouseState): Restored<Record<string, string>> | null {
  if (!isDict(v)) return null;
  const now = s.buttons ?? {};
  const changed = Object.entries(v).filter(([button, action]) => button in now && now[button] !== action) as [string, string][];
  const able = changed.filter(([, action]) => s.buttonOptions?.includes(action));
  return { value: able.length ? Object.fromEntries(able) : null, partial: able.length < changed.length };
}

const zoneOf = (list: readonly ZoneLight[] | undefined, zone: unknown): ZoneLight | undefined => list?.find((z) => z.zone === zone);
function checkZones(v: unknown, s: MouseState): string | null {
  if (!Array.isArray(v) || !v.length) return tx("Işık ayarı okunamadı.");
  for (const z of v as unknown[]) {
    const now = isDict(z) ? zoneOf(s.zones, z.zone) : undefined;
    // Işığını bildirmeyen bölgede henüz seçilmemiş mod boş gelir.
    if (now?.blind && isDict(z) && z.mode == null) continue;
    const bad = checkLight(z, now);
    if (bad) return bad;
  }
  return null;
}
async function writeZones(c: MouseClient, v: ZoneLight[], s: MouseState): Promise<void> {
  for (const z of v) {
    const now = zoneOf(s.zones, z.zone);
    if (now && z.mode && (now.blind || !sameLight(z, now))) await c.setZone?.(z);
  }
}
function checkDebounce(v: unknown, s: MouseState): string | null {
  if (s.debounceOptions) return checkIn(v, s.debounceOptions, "ms");
  const max = s.debounceMax ?? 20;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? null : tx("Debounce 0 ile {0} ms arasında olmalı.", max);
}
const HOMES: readonly unknown[] = ["mouse-stats", "usb-monitor", "media"] satisfies DongleScreen["home"][];

export const MOUSE_SETTINGS = {
  dpi: def<DpiTable>({ key: "dpi", label: tx("DPI kademeleri"), can: (c, s) => !!c.setDpiStages && !!s.dpiStages, read: readDpi, write: async (c, v) => c.setDpiStages?.(v.stages), check: checkDpi, equal: sameDpi, restore: restoreDpi }),
  activeStage: def<number>({
    key: "activeStage",
    label: tx("Aktif kademe"),
    can: (c, s) => !!c.setActiveDpiStage && s.activeDpiStage != null,
    read: (s) => s.activeDpiStage,
    write: async (c, v) => c.setActiveDpiStage?.(v),
    check: (v, s) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < (s.dpiStages?.length ?? 0) ? null : tx("Böyle bir kademe yok.")),
  }),
  polling: def<number>({
    key: "polling",
    label: tx("Polling rate"),
    can: (c, s) => !!c.setPollingRate && s.pollingRates.length > 0,
    read: (s) => s.pollingRateHz,
    write: async (c, v) => c.setPollingRate?.(v),
    check: (v, s) => checkIn(v, s.pollingRates, "Hz"),
  }),
  performanceMode: flag("performanceMode", tx("Rekabetçi sensör modu")),
  longRangeMode: flag("longRangeMode", tx("Uzun mesafe modu")),
  turboMode: flag("turboMode", tx("Turbo sensör modu")),
  lod: def<Lod>({
    key: "lod",
    label: tx("Kaldırma mesafesi (LOD)"),
    can: (c, s) => !!c.setLod && s.lod != null,
    read: (s) => s.lod,
    write: async (c, v) => c.setLod?.(v),
    check: (v, s) => (s.lods.some((x) => x === v) ? null : tx("Bu cihazda böyle bir LOD değeri yok.")),
  }),
  debounce: def<number>({ key: "debounce", label: tx("Debounce süresi"), can: (c, s) => !!c.setDebounce && s.debounceMs != null, read: (s) => s.debounceMs, write: async (c, v) => c.setDebounce?.(v), check: checkDebounce, restore: (v, s) => restoreIn(v, s.debounceOptions ?? [0, s.debounceMax ?? 20]) }),
  motionSync: flag("motionSync", tx("Motion sync")),
  angleSnapping: flag("angleSnapping", tx("Angle snapping")),
  rippleControl: flag("rippleControl", tx("Ripple control")),
  sleep: def<number>({
    key: "sleep",
    label: tx("Uyku süresi"),
    can: (c, s) => !!c.setSleep && s.sleepSeconds != null,
    read: (s) => s.sleepSeconds,
    write: async (c, v) => c.setSleep?.(v),
    check: (v, s) => checkIn(v, s.sleepOptions, tx("sn")),
    restore: (v, s) => restoreIn(v, s.sleepOptions),
  }),
  buttons: def<Record<string, string>>({ key: "buttons", label: tx("Tuş atamaları"), can: (c, s) => !!c.setButton && !!s.buttons, read: (s) => s.buttons, write: writeButtons, check: checkButtons, restore: restoreButtons }),
  dongleLight: def<Light>({
    key: "dongleLight",
    label: tx("Alıcı ışığı"),
    can: (c, s) => !!c.setDongleLight && !!s.dongleLight,
    read: (s) => s.dongleLight,
    write: async (c, v) => c.setDongleLight?.(v),
    check: (v, s) => checkLight(v, s.dongleLight),
    restore: restoreWith((v, s) => fitLight(v, s.dongleLight)),
    equal: sameLight,
    latest: true,
  }),
  lighting: def<Light>({
    key: "lighting",
    label: tx("Mouse ışığı"),
    can: (c, s) => !!c.setLighting && !!s.lighting,
    read: (s) => s.lighting,
    write: async (c, v) => c.setLighting?.(v),
    check: (v, s) => checkLight(v, s.lighting),
    restore: restoreWith((v, s) => fitLight(v, s.lighting)),
    equal: sameLight,
    latest: true,
  }),
  // Yalnızca değişen bölgeler verilir; profil geri yüklenirken hepsi birden gelir.
  zones: def<ZoneLight[]>({
    key: "zones",
    label: tx("Mouse ışığı"),
    can: (c, s) => !!c.setZone && !!s.zones?.length,
    read: (s) => s.zones,
    write: writeZones,
    check: checkZones,
    restore: restoreWith((v, s) => v.map((z) => fitLight(z, zoneOf(s.zones, z.zone)))),
    equal: (wrote, got) =>
      wrote.every((z) => {
        const now = zoneOf(got, z.zone);
        return !!now && (z.mode == null || sameLight(z, now));
      }),
  }),
  dongleLamps: def<number[]>({
    key: "dongleLamps",
    label: tx("Alıcı ışıkları"),
    can: (c, s) => !!c.setDongleLamps && !!s.dongleLamps,
    read: (s) => s.dongleLamps,
    write: async (c, v) => c.setDongleLamps?.(v),
    check: (v, s) => (Array.isArray(v) && v.length === s.dongleLamps?.length && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 3) ? null : tx("Işık ayarı okunamadı.")),
  }),
  dongleScreen: def<DongleScreen>({
    key: "dongleScreen",
    label: tx("Alıcı ekranı"),
    can: (c, s) => !!c.setDongleScreen && !!s.dongleScreen,
    read: (s) => s.dongleScreen,
    write: async (c, v) => c.setDongleScreen?.(v),
    check: (v) => (isDict(v) && typeof v.enabled === "boolean" && typeof v.doubleTap === "boolean" && HOMES.includes(v.home) ? null : tx("Ekran ayarı okunamadı.")),
    equal: (wrote, got) => wrote.enabled === got.enabled && wrote.home === got.home && wrote.doubleTap === got.doubleTap,
  }),
};
export type MouseSettingKey = keyof typeof MOUSE_SETTINGS;
