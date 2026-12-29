import ROWS from "./data/brands.json";
import { tx } from "./i18n";
import type { Gear } from "./types";

/** Yalnızca klavye, mouse, kulaklık veya mikrofon üreten markalar. Liste data/brands.json'dadır. */
export interface Brand {
  id: string;
  name: string;
  categories: readonly Gear[];
  /** Yalnızca 3,5 mm kulaklık üretir: bilgisayara ayar bağlantısı kurmaz, ses ayarı uygulamadan yapılır. */
  wired: boolean;
  match: RegExp;
  /** Yalnızca bu markaya ait olduğu bilinen USB üretici numaraları. */
  vids: readonly number[];
}
interface Row {
  id: string;
  name: string;
  categories: Gear[];
  wired?: boolean;
  vids?: string[];
  match: string;
}

export const BRANDS: readonly Brand[] = (ROWS as Row[]).map((r) => ({
  id: r.id,
  name: r.name,
  categories: r.categories,
  wired: r.wired === true,
  vids: (r.vids ?? []).map((v) => parseInt(v, 16)),
  match: new RegExp(r.match, "i"),
}));
const BY_ID = new Map(BRANDS.map((b) => [b.id, b] as const));
const BY_VENDOR = new Map<number, Brand>();
for (const b of BRANDS) for (const v of b.vids) if (!BY_VENDOR.has(v)) BY_VENDOR.set(v, b);

export const brandById = (id: string | null | undefined): Brand | null => (id ? (BY_ID.get(id) ?? null) : null);
/** "HP / OMEN" → "HP" */
export const shortBrand = (b: Brand): string => b.name.split(" / ")[0] ?? b.name;
/** Düğme ve listelerde görünen ad: kutusunda "MADLIONS" yazar, "FGG" değil. */
export const shownBrand = (b: Brand): string => shortBrand(b).replace("FGG Madlions", "MADLIONS");

function search(text: string): Brand | null {
  let best: { brand: Brand; at: number; length: number } | null = null;
  for (const brand of BRANDS) {
    const hit = brand.match.exec(text);
    if (!hit) continue;
    if (!best || hit.index < best.at || (hit.index === best.at && hit[0].length > best.length)) best = { brand, at: hit.index, length: hit[0].length };
  }
  return best?.brand ?? null;
}
const seen = new Map<string, Brand | null>();
/** Yazıda adı geçen marka: en önce geçen, eşitse uzun olan ("EDIFIER HECATE", "Edifier"den önce gelir). */
export function brandIn(text: string): Brand | null {
  const known = seen.get(text);
  if (known !== undefined) return known;
  const found = search(text);
  if (seen.size > 20000) seen.clear();
  seen.set(text, found);
  return found;
}

/** Aynı firmanın kendi numarasıyla sattığı öbür markalar: Logitech'in ASTRO'su ve Blue'su, HP'nin HyperX'i. */
const SISTERS: Record<string, readonly string[]> = { "logitech-g": ["astro", "blue"], "hp-omen": ["hyperx"], corsair: ["elgato"] };
/** ATK'nın ürettiği markalar: "üretici" alanında ATK yazar, numaraları ortaktır. */
const ATK_FAMILY: readonly string[] = ["atk", "vxe", "vgn", "velota", "fgg-madlions"];
export const inAtkFamily = (id: string | null | undefined): boolean => !!id && ATK_FAMILY.includes(id);

/**
 * Takılan cihazın markası. listed: kimlik listesindeki doğrulanmış marka.
 * Numara tek markaya aitse o marka geçerlidir; "Rival 100 Dell Edition" Dell değil SteelSeries'tir.
 * Ortak numaralarda önce cihazın kendi söylediği ada, sonra listeye bakılır. Hiçbiri yoksa marka tahmin edilmez.
 */
export function findBrand(info: { vendorId: number; name: string; manufacturer: string }, listed?: string): Brand | null {
  const owner = BY_VENDOR.get(info.vendorId) ?? null;
  const said = brandIn(info.name);
  const maker = brandIn(info.manufacturer);
  const known = brandById(listed);
  if (owner) {
    const sister = [said, maker].find((b) => b && SISTERS[owner.id]?.includes(b.id));
    return sister ?? known ?? owner;
  }
  if (said) return said;
  if (known && (!maker || (inAtkFamily(known.id) && inAtkFamily(maker.id)))) return known;
  return maker ?? known;
}

export const GEAR_TEXT: Record<Gear, string> = { keyboard: tx("Klavye"), mouse: "Mouse", audio: tx("Kulaklık"), mic: tx("Mikrofon") };
