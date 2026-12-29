import { tx } from "../../shared/i18n";
import { COLOR } from "../../shared/colors";
import { isDict } from "../../shared/parse";

/** Bir ayarın tek tanımı: arayüz, doğrulama ve profil yedekleme aynı tanımı kullanır. */
export interface Setting<Client, State, Value = unknown> {
  key: string;
  label: string;
  can(client: Client, state: State): boolean;
  read(state: State): Value | null | undefined;
  write(client: Client, value: Value, state: State): Promise<unknown>;
  /** Yazmadan önce sınır denetimi; sorun yoksa null döner. */
  check(value: unknown, state: State): string | null;
  /** Geri okunan değerin yazılanla aynı sayılması; verilmezse birebir karşılaştırılır. */
  equal?(wrote: Value, got: Value): boolean;
  /** Cihaz istenenden farklı bir değer seçtiyse bunun nedeni; bilinmiyorsa null. */
  explain?(wrote: Value, got: Value): string | null;
  /** Yazdıktan sonra yalnızca bu ayarı geri okur; verilmezse bütün durum okunur. */
  refresh?(client: Client, state: State): Promise<State>;
  /** Arka arkaya gelen değişikliklerden yalnızca sonuncusu yazılır. */
  latest?: boolean;
}
export const checkFlag = (v: unknown): string | null => (typeof v === "boolean" ? null : tx("Değer açık/kapalı olmalı."));
export const checkIn = (v: unknown, list: readonly number[] | undefined, unit: string): string | null =>
  typeof v === "number" && list?.includes(v) ? null : tx("Bu cihaz yalnızca şu değerleri kabul eder: {0} {1}.", (list ?? []).join(", "), unit);

const fields = (x: object): [string, unknown][] => Object.entries(x).filter(([, v]) => v !== undefined);
/** Anahtar sırasından bağımsız, kayan nokta payı olan karşılaştırma. */
export function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  if (typeof a === "string" && typeof b === "string") return a === b || (COLOR.test(a) && a.toLowerCase() === b.toLowerCase());
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isDict(a) && isDict(b)) {
    const mine = fields(a);
    return mine.length === fields(b).length && mine.every(([key, value]) => same(value, b[key]));
  }
  return a === b;
}
