import DATA from "./data/sites.json";
import type { Category } from "./types";

/** Üreticinin kendi web ayar sayfası. Uygulama yalnızca data/sites.json'daki adresleri kendi içinde açar. */
export interface Site {
  key: string;
  name: string;
  url: string;
  /** Uygulamanın kendi sürücüsü yok: sayfa doğrudan bununla açılır. */
  first?: boolean;
  /** Ayar sayfası değil, üreticinin indirme sayfası; tarayıcıda açılır. */
  download?: boolean;
  /** Kurulu programın Başlat menüsündeki adı; verilmezse markanın adı aranır. */
  program?: string;
  /** Sayfanın düzgün çalışmak için istediği en küçük alan; pencere darsa sayfa küçültülür. */
  need?: readonly [width: number, height: number];
}
interface Row {
  brand: string;
  category: Category;
  site: Site;
  /** Bu sayfa yalnızca adı uyan modeller içindir; aynı markada üstte olan kazanır. */
  only: RegExp | null;
}
interface RawRow extends Omit<Site, "need"> {
  brand: string;
  category: string;
  need?: number[];
  only?: string;
  /** Kalıpta büyük-küçük harf ayrılır. */
  exact?: boolean;
}
function toSite(r: Omit<RawRow, "brand" | "category">): Site {
  const [width, height] = r.need ?? [];
  return {
    key: r.key,
    name: r.name,
    url: r.url,
    ...(r.first ? { first: true } : {}),
    ...(r.download ? { download: true } : {}),
    ...(r.program ? { program: r.program } : {}),
    ...(width && height ? { need: [width, height] as const } : {}),
  };
}
const TABLE: readonly Row[] = (DATA.table as RawRow[]).map((r) => ({
  brand: r.brand,
  category: r.category as Category,
  site: toSite(r),
  only: r.only ? new RegExp(r.only, r.exact ? "" : "i") : null,
}));

export const VIA_SITE: Site = toSite(DATA.via);
/** Birçok markanın aynı anda kullandığı ortak üretici sayfaları; sürücüsü olmayan cihazda kullanıcı sırayla dener. */
export const COMMON: Record<"mouse" | "keyboard", readonly Site[]> = {
  keyboard: (DATA.common.keyboard as RawRow[]).map(toSite),
  mouse: (DATA.common.mouse as RawRow[]).map(toSite),
};
export const isCommon = (s: Site): boolean => s.key.startsWith("ortak-");

const byKey = (list: readonly Site[]): Site[] => [...new Map(list.map((s) => [s.key, s] as const)).values()];
export const SITES: readonly Site[] = byKey([...TABLE.map((r) => r.site), VIA_SITE, ...COMMON.keyboard, ...COMMON.mouse]);

export const siteFor = (brandId: string | null, category: Category, model = ""): Site | null =>
  TABLE.find((r) => r.brand === brandId && r.category === category && (!r.only || r.only.test(model)))?.site ?? null;
export const sitesFor = (brandId: string, category: Category): Site[] => TABLE.filter((r) => r.brand === brandId && r.category === category).map((r) => r.site);
export const sitesOf = (brandId: string): Site[] => byKey(TABLE.filter((r) => r.brand === brandId).map((r) => r.site));

/** Madlions klavyesi sayfada çıkmazsa denenecek öbür sürümün sayfası. */
const TWIN: Record<string, string> = { fgg: "fgg-ilk", "fgg-ilk": "fgg" };
export const otherVersion = (s: Site): Site | null => SITES.find((x) => x.key === TWIN[s.key]) ?? null;

/** Sayfa kendi alan adının içinde gezebilir (örneğin legacy.w1.software), dışarı çıkamaz. */
export function onSite(site: Site, url: string): boolean {
  try {
    const target = new URL(url);
    const root = new URL(site.url).hostname.replace(/^www\./, "");
    return target.protocol === "https:" && (target.hostname === root || target.hostname.endsWith(`.${root}`));
  } catch {
    return false;
  }
}
/** Birçok ayar sayfası daha dar pencerede "pencere çok küçük" deyip çalışmıyor. */
const WIDE = [1280, 700] as const;
export function zoomFor(site: Site, width: number, height: number): number {
  if (width <= 0 || height <= 0) return 1;
  const [w, h] = site.need ?? WIDE;
  return Math.max(0.5, Math.min(1, width / w, height / h));
}
