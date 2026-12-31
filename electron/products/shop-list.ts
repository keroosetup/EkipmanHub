import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import DATA from "../../src/shared/data/shops.json";
import { errorText, pause } from "../../src/shared/errors";
import { isDict, parseJson, type Dict } from "../../src/shared/parse";
import { isGear, type Product, type ProductColor } from "../../src/shared/products";
import { cleanShop, SHOPS, unique, type Shop } from "../../src/shared/shops";
import { isImage } from "./images-from";

export type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;
type Clean = (list: Product[]) => Product[];

/* ---- Mağazanın ürün listesi (Shopify products.json) ---- */
const dicts = (x: unknown): Dict[] => (Array.isArray(x) ? x.filter(isDict) : []);
/** Boş metin, "null" veya "undefined" yazısına dönüşmesin. */
const text = (x: unknown): string => (typeof x === "string" ? x : typeof x === "number" ? String(x) : "");
const COLOR_OPTION = /renk|colou?r/i;
const SPARE_IMAGES = 4;
/** Her rengin kendi fotoğrafı: "Renk" seçeneğindeki değer ve o varyanta bağlı görsel. */
function colorsOf(p: Dict): ProductColor[] {
  const options = Array.isArray(p.options) ? (p.options as unknown[]) : [];
  const at = options.findIndex((o) => COLOR_OPTION.test(typeof o === "string" ? o : isDict(o) ? text(o.name) : ""));
  if (at < 0) return [];
  const images = dicts(p.images);
  const colors: ProductColor[] = [];
  for (const v of dicts(p.variants)) {
    const name = text(v[`option${at + 1}`])
      .replace(/\s*[[(].*?[\])]/g, "")
      .trim();
    const own = isDict(v.featured_image) ? v.featured_image.src : undefined;
    const linked = images.find((i) => (Array.isArray(i.variant_ids) && i.variant_ids.includes(v.id)) || (!!v.image_id && i.id === v.image_id));
    const image = own ?? linked?.src;
    if (name && isImage(image) && !colors.some((c) => c.name === name)) colors.push({ name, image });
  }
  return colors.length > 1 ? colors : [];
}
function toProduct(p: Dict): Product[] {
  const images = dicts(p.images).map((i) => i.src);
  const [image] = images;
  if (typeof p.title !== "string" || !isImage(image)) return [];
  const colors = colorsOf(p);
  // Renk seçeneği yoksa sıradaki fotoğraflar yedektir: ilkinin arka planı temiz değilse onlardan biri kullanılır.
  const more = colors.length ? [] : images.slice(1, 1 + SPARE_IMAGES).filter(isImage);
  return [{ ...(colors.length ? { colors } : {}), ...(more.length ? { more } : {}), title: p.title, vendor: text(p.vendor), type: text(p.product_type), image, handle: text(p.handle) }];
}
export function parsePage(json: unknown): Product[] {
  if (!isDict(json) || !Array.isArray(json.products)) throw new Error("Mağaza listesi beklenen biçimde değil.");
  return dicts(json.products).flatMap(toProduct);
}

const CARD = /<span\b[^>]*\bdata-light-src="([^"]+)"[^>]*\baria-label="([^"]+)"/g;
const plain = (s: string): string => s.replace(/&#x([\da-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
/** Kategori sayfasındaki ürün kartları: ad ve açık zeminli fotoğraf. */
export function parseCards(html: string, base: string, vendor: string, type: string): Product[] {
  return [...html.matchAll(CARD)].flatMap(([, src, label]) => {
    const image = new URL(plain(src!), base).href;
    const title = plain(label!).trim();
    return isImage(image) ? [{ title, vendor, type, image, handle: title }] : [];
  });
}

/* ---- Hangi mağazadan ne alınır ---- */
const NOT_OWN = /keycap|kulakl[ıi]k ped|\bped[iı]\b|\bstand(?!l)|holder|bungee|switch puller/i;
/** Üretici mağazasındaki ürünün türü adından bulunur; stant, ped, tuş takımı ve mousepad gibi aksesuarlar alınmaz. */
export function ownProduct(p: Product, vendor: string): Product[] {
  const name = `${p.type} ${p.title}`;
  if (NOT_OWN.test(name)) return [];
  const type = /klavye|keyboard/i.test(name) ? "Keyboard" : /mouse ?pad|desk ?mat/i.test(name) ? null : /\bmouse\b|\bmice\b/i.test(name) ? "Mouse" : /kulakl|headset|headphone/i.test(name) ? "Headset" : null;
  return type ? [{ ...p, vendor, type }] : [];
}
const AUDIO = /headset|headphone|earphone|in-ear|iem|earbud/i;
const AUDIO_EXTRA = /bundle|open box|b-stock|microphone|\bdac\b|\bamp\b|cable|stand|pads?\b|case\b/i;
/** Kulaklık mağazalarından yalnızca kulaklıklar alınır. */
const audioOnly: Clean = (list) => list.filter((p) => AUDIO.test(`${p.type} ${p.title}`) && !AUDIO_EXTRA.test(p.title)).map((p) => (AUDIO.test(p.type) ? p : { ...p, type: "Headset" }));
/** Fifine kulaklıklarından yalnızca H13 satılıyor; EVO X serisi gösterilmez. */
const wanted = (p: Product): boolean => isGear(p) && !/evo ?x/i.test(p.title) && (!/fifine/i.test(p.vendor) || /^mic/i.test(p.type) || /\bH13\b/i.test(p.title));

interface Source {
  url: string;
  file: string;
  clean: Clean;
  /** Büyük mağazalar bağlanınca süzülüp saklanır; küçük mağazaların listesi olduğu gibi saklanır, okunurken süzülür. */
  early: boolean;
  brand?: string;
  pages?: Shop["pages"];
}
interface ExtraShop {
  url: string;
  file: string;
  maker?: string;
}
const cleanExtra = ({ maker }: ExtraShop): Clean => (maker ? (list) => list.flatMap((p) => ownProduct(p, maker)) : audioOnly);
export const SOURCES: readonly Source[] = [
  { ...DATA.main, clean: (list) => list, early: false },
  ...(DATA.extra as ExtraShop[]).map((s): Source => ({ url: s.url, file: s.file, clean: cleanExtra(s), early: false })),
  ...SHOPS.map((s): Source => ({ url: s.url, file: `1-${s.file}`, clean: (list) => cleanShop(list, s), early: true, brand: s.brand, pages: s.pages })),
];
/** Mağazası liste vermeyen markaların elle yazılmış modelleri. */
const FIXED: readonly Product[] = DATA.fixed;

/* ---- İndirme ve saklama ---- */
const WEEK = 7 * 86_400_000;
const PAGE_SIZE = 250;
const MAX_PAGES = 20;
const PAGE_LIMIT = 20_000;
interface Saved {
  at: number;
  list: Product[];
}
async function readSaved(file: string): Promise<Saved | null> {
  const old = parseJson(await readFile(file, "utf8").catch(() => null));
  return isDict(old) && Array.isArray(old.list) ? { at: Number(old.at) || 0, list: old.list as Product[] } : null;
}
async function downloadPages(source: Source, get: Fetch, wait: number): Promise<Product[]> {
  const list: Product[] = [];
  for (const [page, type] of Object.entries(source.pages ?? {})) {
    const r = await get(`${source.url}/Kategori/${encodeURIComponent(page)}`, { signal: AbortSignal.timeout(PAGE_LIMIT) });
    if (!r.ok) throw new Error(`Mağaza ${r.status} döndürdü`);
    list.push(...parseCards(await r.text(), source.url, source.brand ?? "", type));
    await pause(wait);
  }
  if (!list.length) throw new Error("Liste boş");
  return unique(source.clean(list));
}
async function download(url: string, get: Fetch, clean: Clean, wait: number): Promise<Product[]> {
  const list: Product[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await get(`${url}/products.json?limit=${PAGE_SIZE}&page=${page}`, { signal: AbortSignal.timeout(PAGE_LIMIT) });
    if (!r.ok) throw new Error(`Mağaza ${r.status} döndürdü`);
    const json: unknown = await r.json();
    list.push(...clean(parsePage(json)));
    if (!(json as { products: unknown[] }).products.length) break;
    await pause(wait);
  }
  if (!list.length) throw new Error("Liste boş");
  return list;
}
interface Options {
  now?: number;
  /** İki sayfa arasında beklenen süre: mağazalar art arda istekleri engelliyor. */
  wait?: number;
}
interface Stock {
  list: Product[];
  /** Mağazaya ulaşılamadı: liste eski veya boş. */
  missed: boolean;
}
/** Listeyi haftada bir yeniler. İnternet yoksa eldeki listeyi, o da yoksa boş liste döner. */
export async function loadShop(dir: string, get: Fetch, source: Source, { now = Date.now(), wait = 100 }: Options = {}): Promise<Stock> {
  const file = path.join(dir, source.file);
  const old = await readSaved(file);
  if (old && now - old.at < WEEK) return { list: old.list, missed: false };
  let list: Product[];
  try {
    list = source.pages ? await downloadPages(source, get, wait) : await download(source.url, get, source.early ? source.clean : (l) => l, wait);
  } catch (e) {
    console.error("Mağaza", source.url, errorText(e));
    return { list: old?.list ?? [], missed: true };
  }
  // Disk doluysa liste yine kullanılır, yalnızca saklanmaz.
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(file, JSON.stringify({ at: now, list }));
  } catch (e) {
    console.error("Ürün listesi", errorText(e));
  }
  return { list, missed: false };
}

const AT_ONCE = 5;
const TELL_EVERY = 1500;
/** Diskte ne varsa hemen verir; ardından mağazalar geldikçe liste büyür. Aynı anda en çok 5 mağazaya bağlanılır. missed: ulaşılamayan mağaza var. */
export async function loadAll(dir: string, get: Fetch, tell: (list: Product[]) => void = () => undefined, options: Options & { every?: number } = {}): Promise<Stock> {
  const { every = TELL_EVERY } = options;
  const shown = (source: Source, list: Product[]): Product[] => (source.early ? list : source.clean(list));
  const parts = await Promise.all(SOURCES.map(async (s) => shown(s, (await readSaved(path.join(dir, s.file)))?.list ?? [])));
  const all = (): Product[] => unique([...parts.flat(), ...FIXED].filter(wanted));
  tell(all());
  let last = 0;
  let untold = false;
  let missed = false;
  const queue = [...SOURCES.entries()];
  const work = async (): Promise<void> => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [i, source] = next;
      const stock = await loadShop(dir, get, source, options);
      missed ||= stock.missed;
      const list = shown(source, stock.list);
      if (!list.length || JSON.stringify(list) === JSON.stringify(parts[i])) continue;
      parts[i] = list;
      untold = true;
      if (Date.now() - last < every) continue;
      last = Date.now();
      untold = false;
      tell(all());
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const list = all();
  if (untold) tell(list);
  return { list, missed };
}
