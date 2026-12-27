/** Windows'un her klavye ve mouse'ta geçerli ayarları (SystemParametersInfo). */
export interface BasicState { speed: number; accel: number; lines: number; double: number; delay: number; rate: number }
export type BasicKey = keyof BasicState;
export const BASIC_KEYS: readonly BasicKey[] = ["speed", "accel", "lines", "double", "delay", "rate"];
export const BASIC_DEFAULT: BasicState = { speed: 10, accel: 1, lines: 3, double: 500, delay: 1, rate: 31 };
export const BASIC_LIMIT: Record<BasicKey, readonly [number, number]> = { speed: [1, 20], accel: [0, 1], lines: [1, 20], double: [200, 900], delay: [0, 3], rate: [0, 31] };
/** Yardımcıya giden satır; tanınmayan ad veya aralık dışı değer hiç gönderilmez. */
export function basicLine(key?: unknown, value?: unknown): string | null {
  if (key == null) return "input";
  const lim = typeof key === "string" && Object.hasOwn(BASIC_LIMIT, key) ? BASIC_LIMIT[key as BasicKey] : null;
  return lim && typeof value === "number" && Number.isInteger(value) && value >= lim[0] && value <= lim[1] ? `input|${key as string}|${value}` : null;
}
export function parseBasic(line: string): BasicState | null {
  const m = /^ok;(\d+);([01]);(-?\d+);(\d+);(\d+);(\d+)$/.exec(line.trim()); if (!m) return null;
  const n = m.slice(1).map(Number); return { speed: n[0]!, accel: n[1]!, lines: n[2]! < 0 ? 20 : n[2]!, double: n[3]!, delay: n[4]!, rate: n[5]! };
}
