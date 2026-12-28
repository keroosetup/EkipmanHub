import { tx } from "./dil";
import { clean, type Trouble } from "./log";
import VERIFIED from "./prints.json";
import type { Category, Peripheral, RawHid } from "./types";

/**
 * Cihazın parmak izi: kendini tanıttığı ad, yazılım sürümü ve bölümleri. Aynı çipi kullanan iki ürün çoğunlukla bunların birinde ayrılır.
 * Üçü de aynıysa iki ürün dışarıdan ayırt edilemez; o zaman tahmin edilmez, sorulur.
 */
export function printOf(list: readonly RawHid[], product: string): string {
  const shape = [...new Set(list.map((d) => [d.interface ?? -1, d.usagePage ?? 0, d.usage ?? 0].map((n) => (n < 0 ? "x" : n.toString(16))).join(".")))].sort().join(" ");
  const release = list.find((d) => typeof d.release === "number")?.release;
  return `${product.trim()}|${release === undefined ? "" : release.toString(16)}|${shape}`;
}
export interface Verified { id: string; print: string; name: string; brandId: string; category: Category }
/** Gerçek cihazdan gelen raporlarla doğrulanmış parmak izleri. Aynı izi iki ürün bildirdiyse iz ayırt edici değildir, kullanılmaz. */
export function verified(id: string, print: string, table: readonly Verified[] = VERIFIED as Verified[]): Verified | null {
  const hits = table.filter((v) => v.id === id && v.print === print);
  return hits.length && hits.every((h) => h.name === hits[0]!.name) ? hits[0]! : null;
}
/** Kullanıcının cevabı yalnızca aynı parmak izli cihaza uygulanır; eski kayıtlarda iz yoktur, numara yeter. */
export const answers = (c: { vendorId: number; productId: number; print?: string }, d: Pick<Peripheral, "vendorId" | "productId" | "print">): boolean => c.vendorId === d.vendorId && c.productId === d.productId && (c.print === undefined || c.print === d.print);

export const FORM = "https://tally.so/r/J1LlO7";
/** Kullanıcının gönderdiği raporlar. Son satır panelin okuduğu veridir; seri numarası ve Windows yolu yazılmaz. */
const idOf = (d: Pick<Peripheral, "vendorId" | "productId">) => [d.vendorId, d.productId].map((n) => n.toString(16).padStart(4, "0")).join(":");
export function wrongReport(d: Peripheral, right: string, shown: string, version: string, at = Date.now()): string {
  return [tx("EkipmanHub yanlış tanıma raporu"), `${tx("Doğrusu")}: ${right}`, `${tx("Uygulamanın yazdığı")}: ${shown}`, JSON.stringify({ ekipmanhub: "tani", at, v: version, id: idOf(d), print: d.print ?? "", maker: d.manufacturer, name: right, shown, category: d.category, link: d.transport })].join("\n");
}
export interface Problem { at: number; version: string; store: boolean; kind: string; text: string; devices: readonly Peripheral[]; errors: readonly Trouble[]; failing: ReadonlySet<string> }
export function problemReport(p: Problem): string {
  const devices = p.devices.filter((d) => ["keyboard", "mouse", "audio", "mic"].includes(d.category) && !d.internal && !d.demo).slice(0, 12).map((d) => ({ name: clean(d.name), id: idOf(d), category: d.category, print: d.print ?? "", ...(p.failing.has(d.id) ? { error: true } : {}) }));
  return [tx("EkipmanHub sorun raporu"), `${p.kind}: ${p.text.trim() || "-"}`, JSON.stringify({ ekipmanhub: "sorun", at: p.at, v: p.version, store: p.store, kind: p.kind, text: p.text.trim(), devices, errors: p.errors.slice(-10).map((e) => ({ at: e.at, text: e.text, n: e.n })) })].join("\n");
}
