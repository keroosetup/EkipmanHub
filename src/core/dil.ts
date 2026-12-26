import EN from "./en.json";
/** Arayüz dili. Metinler kodda Türkçe durur; İngilizcesi en.json'dadır. {0}, {1} yerine sırayla değerler gelir. */
export type Lang = "tr" | "en";
const read = (): Lang => { if (typeof localStorage === "undefined") return "tr"; try { const v = JSON.parse(localStorage.getItem("uph.lang") ?? "null") as unknown; if (v === "tr" || v === "en") return v; } catch { /* kayıt yok */ } return typeof navigator !== "undefined" && navigator.language && !/^tr\b/i.test(navigator.language) ? "en" : "tr"; };
export let lang: Lang = read();
export const useLang = (l: Lang) => { lang = l; };
export function saveLang(l: Lang) { try { localStorage.setItem("uph.lang", JSON.stringify(l)); } catch { /* depolama yok */ } }
/** Yüzde ve ondalık yazımı dile göre: %78 / 78%, 0,5 / 0.5 */
export const pct = (n: number | string) => (lang === "en" ? `${n}%` : `%${n}`);
export const dec = (n: number | string) => (lang === "en" ? String(n) : String(n).replace(".", ","));
export function tx(key: string, ...values: unknown[]): string {
  const text = lang === "en" ? (EN as Record<string, string>)[key] ?? key : key;
  return values.length ? text.replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)] ?? "")) : text;
}
