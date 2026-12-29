/** Windows'un her klavye ve mouse'ta geçerli ayarları (SystemParametersInfo). */
export interface BasicState {
  speed: number;
  accel: number;
  lines: number;
  double: number;
  delay: number;
  rate: number;
}
export type BasicKey = keyof BasicState;
export const BASIC_KEYS: readonly BasicKey[] = ["speed", "accel", "lines", "double", "delay", "rate"];
export const BASIC_DEFAULT: BasicState = { speed: 10, accel: 1, lines: 3, double: 500, delay: 1, rate: 31 };
export const BASIC_LIMIT: Record<BasicKey, readonly [min: number, max: number]> = { speed: [1, 20], accel: [0, 1], lines: [1, 20], double: [200, 900], delay: [0, 3], rate: [0, 31] };
const isBasicKey = (key: unknown): key is BasicKey => typeof key === "string" && Object.hasOwn(BASIC_LIMIT, key);

/** Yardımcıya giden satır; tanınmayan ad veya aralık dışı değer hiç gönderilmez. */
export function basicLine(key?: unknown, value?: unknown): string | null {
  if (key == null) return "input";
  if (!isBasicKey(key) || typeof value !== "number" || !Number.isInteger(value)) return null;
  const [min, max] = BASIC_LIMIT[key];
  return value >= min && value <= max ? `input|${key}|${value}` : null;
}
export function parseBasic(line: string): BasicState | null {
  const m = /^ok;(\d+);([01]);(-?\d+);(\d+);(\d+);(\d+)$/.exec(line.trim());
  if (!m) return null;
  const n = (i: number): number => Number(m[i]);
  // Windows'ta "her seferinde bir ekran" seçiliyse satır sayısı eksi gelir.
  return { speed: n(1), accel: n(2), lines: n(3) < 0 ? 20 : n(3), double: n(4), delay: n(5), rate: n(6) };
}
