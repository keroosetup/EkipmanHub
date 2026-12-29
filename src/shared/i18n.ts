import EN from "./data/en.json";

/** Arayüz dili. Metinler kodda Türkçe durur, İngilizcesi en.json'dadır. {0}, {1} yerine sırayla değerler gelir. */
export type Lang = "tr" | "en";
const KEY = "uph.lang";
const ENGLISH = EN as Record<string, string>;

function initial(): Lang {
  if (typeof localStorage === "undefined") return "tr";
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved === "tr" || saved === "en") return saved;
  } catch {
    // Kayıt bozuk: sistemin diline bakılır.
  }
  const system = typeof navigator === "undefined" ? "" : navigator.language;
  return system && !/^tr\b/i.test(system) ? "en" : "tr";
}

let current: Lang = initial();
export const lang = (): Lang => current;
export function useLang(next: Lang): void {
  current = next;
}
export function saveLang(next: Lang): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Depolama yok: seçim yalnızca bu açılışta geçerlidir.
  }
}

export function tx(key: string, ...values: unknown[]): string {
  const text = current === "en" ? (ENGLISH[key] ?? key) : key;
  return values.length ? text.replace(/\{(\d)\}/g, (_, i: string) => String(values[Number(i)] ?? "")) : text;
}
/** Yüzde ve ondalık yazımı dile göre: %78 / 78%, 0,5 / 0.5 */
export const pct = (n: number | string): string => (current === "en" ? `${n}%` : `%${n}`);
export const dec = (n: number | string): string => (current === "en" ? String(n) : String(n).replace(".", ","));
