import { tx } from "./dil";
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

/** Kopyalanıp elle gönderilen rapor. Seri numarası ve Windows yolu yazılmaz. */
export function wrongReport(d: Peripheral, right: string, shown: string, version: string): string {
  const id = [d.vendorId, d.productId].map((n) => n.toString(16).padStart(4, "0")).join(":");
  return [tx("EkipmanHub yanlış tanıma raporu"), `${tx("Doğrusu")}: ${right}`, `${tx("Uygulamanın yazdığı")}: ${shown}`, JSON.stringify({ v: version, id, print: d.print ?? "", maker: d.manufacturer, name: right, category: d.category, link: d.transport })].join("\n");
}
