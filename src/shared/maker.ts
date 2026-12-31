import { brandById, type Brand } from "./brands";
import { listedIds } from "./enumerate";
import { sitesOf, type Site } from "./sites";
import type { Gear } from "./types";

/** Üreticinin ayar arayüzü nasıl açılır? Tarayıcıda çalışan sayfa uygulamanın içinde, Windows programı kendi penceresinde açılır. */
export type Embed = "webview" | "external";
export const embedOf = (s: Site): Embed => (s.download ? "external" : "webview");
export interface MakerApp {
  name: string;
  app: "web" | "desktop";
  embed: Embed;
  /** Ayar sayfası ya da programın indirme sayfası. */
  url: string;
}
/** Markanın bütün kaydı: numaraları, türleri ve üretici arayüzleri. Kaynak: brands.json, ids.json, via.json, sites.json. */
export interface BrandRecord {
  id: string;
  name: string;
  categories: readonly Gear[];
  /** Yalnızca bu markaya ait üretici numaraları (VID). */
  vids: readonly number[];
  /** Doğrulanmış "VID:PID" numaraları. */
  ids: readonly string[];
  apps: readonly MakerApp[];
}
export function brandRecord(id: string): BrandRecord | null {
  const b = brandById(id);
  if (!b) return null;
  return {
    id,
    name: b.name,
    categories: b.categories,
    vids: b.vids,
    ids: listedIds().flatMap(([key, row]) => (row[0] === id ? [key] : [])),
    apps: sitesOf(id).map((s) => ({ name: s.name, app: s.download ? "desktop" : "web", embed: embedOf(s), url: s.url })),
  };
}

/** Kaldırma, yardım ve güncelleme kısayolları program değildir. */
const NOT_APP = /uninstall|kald[ıi]r|\bhelp\b|yard[ıi]m|manual|k[ıi]lavuz|readme|website|web sitesi|support|updater?\b|ekipmanhub/i;
/** Başlat menüsündeki kısayollardan üreticinin ayar programı; en kısa ad asıl programdır. */
export function pickProgram(names: readonly string[], site: Site, brand: Pick<Brand, "match">): string | null {
  const wanted = site.program ? new RegExp(site.program, "i") : brand.match;
  return names.filter((n) => wanted.test(n) && !NOT_APP.test(n)).sort((a, b) => a.length - b.length || a.localeCompare(b))[0] ?? null;
}
