import { tx } from "../../shared/i18n";
import { isDict } from "../../shared/parse";
import type { DeadZone, KeyboardClient, KeyboardLight, KeyboardState, SocdMode, SocdPair } from "../../shared/types";
import { checkLight, explainLight, fitLight, sameLight } from "./light";
import { checkFlag, checkIn, restoreIn, restoreWith, type Setting } from "./setting";

type K<V> = Setting<KeyboardClient, KeyboardState, V>;
const def = <V>(d: K<V>): K<V> => d;

const MODES: readonly unknown[] = ["last", "neutral", "first"] satisfies SocdMode[];
const isPlace = (x: unknown): x is string => typeof x === "string" && /^\d+:\d+$/.test(x);
function checkSocd(v: unknown): string | null {
  if (!Array.isArray(v)) return tx("SOCD listesi okunamadı.");
  const used = new Set<string>();
  for (const pair of v as unknown[]) {
    if (!isDict(pair) || !isPlace(pair.a) || !isPlace(pair.b) || pair.a === pair.b || !MODES.includes(pair.mode)) return tx("SOCD çifti geçersiz.");
    if (used.has(pair.a) || used.has(pair.b)) return tx("Bir tuş yalnızca tek bir çiftte olabilir.");
    used.add(pair.a).add(pair.b);
  }
  return null;
}
const inZone = (n: unknown): boolean => typeof n === "number" && n >= 0 && n <= 0.5;

export const KEYBOARD_SETTINGS = {
  polling: def<number>({
    key: "polling",
    label: tx("Polling / tarama hızı"),
    can: (c, s) => !!c.setPollingRate && s.pollingRateHz != null,
    read: (s) => s.pollingRateHz,
    write: async (c, v) => c.setPollingRate?.(v),
    check: (v, s) => checkIn(v, s.pollingRates, "Hz"),
  }),
  sleep: def<number>({
    key: "sleep",
    label: tx("Uyku süresi"),
    can: (c, s) => !!c.setSleep && s.sleepSeconds != null,
    read: (s) => s.sleepSeconds,
    write: async (c, v) => c.setSleep?.(v),
    check: (v, s) => checkIn(v, s.sleepOptions, tx("sn")),
    restore: (v, s) => restoreIn(v, s.sleepOptions),
  }),
  deadZone: def<DeadZone>({
    key: "deadZone",
    label: tx("Ölü bölge"),
    can: (c, s) => !!c.setDeadZone && !!s.deadZone,
    read: (s) => s.deadZone,
    write: async (c, v) => c.setDeadZone?.(v),
    check: (v) => (isDict(v) && inZone(v.top) && inZone(v.bottom) ? null : tx("Ölü bölge 0,0 ile 0,5 mm arasında olmalı.")),
  }),
  gameMode: def<boolean>({ key: "gameMode", label: tx("Oyun modu"), can: (c, s) => !!c.setGameMode && s.gameMode != null, read: (s) => s.gameMode, write: async (c, v) => c.setGameMode?.(v), check: checkFlag }),
  light: def<KeyboardLight>({
    key: "light",
    label: tx("Aydınlatma"),
    can: (c, s) => !!c.setLight && !!s.light,
    read: (s) => s.light,
    write: async (c, v) => c.setLight?.(v),
    check: (v, s) => checkLight(v, s.light),
    restore: restoreWith((v, s) => fitLight(v, s.light)),
    equal: sameLight,
    explain: explainLight,
    latest: true,
    refresh: async (c, s) => (c.readLight ? { ...s, light: await c.readLight() } : c.readStatus()),
  }),
  socd: def<SocdPair[]>({ key: "socd", label: "SOCD / Snap Tap", can: (c, s) => !!c.setSocd && !!s.socd, read: (s) => s.socd, write: async (c, v) => c.setSocd?.(v), check: checkSocd }),
};
export type KeyboardSettingKey = keyof typeof KEYBOARD_SETTINGS;
