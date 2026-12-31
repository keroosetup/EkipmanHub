import { BRANDS, type Brand } from "./brands";
import { isType, sameBrand, type Product } from "./products";
import { siteFor } from "./sites";
import { GEARS, type Gear } from "./types";

/**
 * Bütün markalar listelenir: kendi programı olanın ayarı "Üretici Ayarı" sekmesinden açılır.
 * Tek istisna XVX: kullanıcının kararıyla yalnızca uygulamada ayarlanabilen klavyeleri durur.
 */
const ONLY_INSIDE: Readonly<Record<string, readonly Gear[]>> = { xvx: ["keyboard"] };
export const OFFERED: readonly Brand[] = BRANDS.map((b) => {
  const only = ONLY_INSIDE[b.id];
  return only ? { ...b, categories: b.categories.filter((c) => only.includes(c)) } : b;
});
export const gearOf = (p: Product): Gear | null => GEARS.find((c) => isType(c, p.type)) ?? null;
export function offers(brandId: string, p: Product): boolean {
  const gear = gearOf(p);
  if (!gear) return false;
  return !ONLY_INSIDE[brandId] || !siteFor(brandId, gear, p.title)?.download;
}
/** Markası bilinmeyen ürün de listelenir. */
export function isListed(p: Product): boolean {
  const brand = BRANDS.find((b) => sameBrand(p, b.name));
  return !brand || offers(brand.id, p);
}
