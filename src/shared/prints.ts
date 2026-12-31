import TABLE from "./data/prints.json";
import type { Category, Device, RawHid } from "./types";

/**
 * Cihazın parmak izi: kendini tanıttığı ad, yazılım sürümü ve bölümleri. Aynı çipi kullanan iki ürün çoğunlukla bunların birinde ayrılır.
 * Üçü de aynıysa iki ürün dışarıdan ayırt edilemez; o zaman tahmin edilmez, kullanıcıya sorulur.
 */
export function printOf(parts: readonly RawHid[], product: string): string {
  const part = (n: number): string => (n < 0 ? "x" : n.toString(16));
  const shape = [...new Set(parts.map((d) => [d.interface ?? -1, d.usagePage ?? 0, d.usage ?? 0].map(part).join(".")))].sort().join(" ");
  const release = parts.find((d) => typeof d.release === "number")?.release;
  return `${product.trim()}|${release === undefined ? "" : release.toString(16)}|${shape}`;
}
export interface Verified {
  id: string;
  print: string;
  name: string;
  brandId: string;
  category: Category;
}
/** Gerçek cihazdan gelen raporlarla doğrulanmış parmak izleri. Aynı izi iki ürün bildirdiyse iz ayırt edici değildir, kullanılmaz. */
export function verified(id: string, print: string, table: readonly Verified[] = TABLE as Verified[]): Verified | null {
  const hits = table.filter((v) => v.id === id && v.print === print);
  const [first] = hits;
  return first && hits.every((h) => h.name === first.name) ? first : null;
}
/** Kullanıcının cevabı yalnızca aynı parmak izli cihaza uygulanır; eski kayıtlarda iz yoktur, numara yeter. */
export const answers = (answer: { vendorId: number; productId: number; print?: string; maker?: string }, d: Pick<Device, "vendorId" | "productId" | "print"> & { manufacturer?: string; maker?: string }): boolean =>
  answer.vendorId === d.vendorId && answer.productId === d.productId && (answer.print === undefined || answer.print === d.print) &&
  (answer.maker === undefined || answer.maker === (d.manufacturer ?? d.maker ?? answer.maker));
