import { BRANDS, type Brand } from "./brands";
import { brandHasDriver } from "./driver-brands";
import { isType, sameBrand, type Product } from "./products";
import { siteFor, sitesFor } from "./sites";
import { GEARS, type Category, type Gear } from "./types";

/**
 * Listelerde yalnızca bu uygulamadan ayarlanabilenler durur. Üreticinin Windows programını isteyen marka ve modeller gösterilmez.
 * Bu yalnızca listeleri etkiler: öyle bir cihaz takılırsa yine kendi markası ve adıyla tanınır, başka marka sanılmaz.
 */
const isSound = (c: Category): boolean => c === "audio" || c === "mic";
function usable(brandId: string, category: Category): boolean {
  if (isSound(category) || brandHasDriver(brandId)) return true;
  const sites = sitesFor(brandId, category);
  return !sites.length || sites.some((s) => !s.download);
}
export const OFFERED: readonly Brand[] = BRANDS.flatMap((b) => {
  const categories = b.categories.filter((c) => usable(b.id, c));
  return categories.length ? [{ ...b, categories }] : [];
});
export const gearOf = (p: Product): Gear | null => GEARS.find((c) => isType(c, p.type)) ?? null;
export function offers(brandId: string, p: Product): boolean {
  const gear = gearOf(p);
  if (!gear) return false;
  return isSound(gear) || brandHasDriver(brandId) || !siteFor(brandId, gear, p.title)?.download;
}
/** Uygulamadan ayarlanamayan model listelenmez; markası bilinmeyen ürün listelenir. */
export function isListed(p: Product): boolean {
  const brand = BRANDS.find((b) => sameBrand(p, b.name));
  return !brand || offers(brand.id, p);
}
