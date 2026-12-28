import { brandHasDriver } from "../adapters/registry";
import { BRANDS, type Brand, type Gear } from "./catalog";
import { TYPE, type Product } from "./products";
import { siteFor, sitesFor } from "./sites";

/**
 * Listelerde yalnızca bu uygulamadan ayarlanabilenler durur. Üreticinin Windows programını isteyen marka ve modeller gösterilmez.
 * Bu yalnızca listeleri etkiler: öyle bir cihaz takılırsa yine kendi markası ve adıyla tanınır, başka marka sanılmaz.
 */
const usable = (brandId: string, c: Brand["categories"][number]): boolean => { if (c === "audio" || c === "mic" || brandHasDriver(brandId)) return true; const s = sitesFor(brandId, c); return !s.length || s.some((x) => !x.download); };
export const OFFERED: readonly Brand[] = BRANDS.flatMap((b) => { const categories = b.categories.filter((c) => usable(b.id, c)); return categories.length ? [{ ...b, categories }] : []; });
export const kindOf = (p: Product): Gear | null => (["keyboard", "mouse", "audio", "mic"] as const).find((c) => TYPE[c]!.test(p.type)) ?? null;
export function offers(brandId: string, p: Product): boolean {
  const c = kindOf(p); if (!c) return false; if (c === "audio" || c === "mic" || brandHasDriver(brandId)) return true;
  return !siteFor(brandId, c, p.title)?.download;
}
