import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { isGear, type Product } from "../src/core/products";
import { clean, SHOPS, unique } from "../src/core/shops";

export const SHOP = "https://wraithesports.com", CDN = "cdn.shopify.com", WEEK = 7 * 864e5;
type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;

export function parsePage(json: unknown): Product[] {
  const list = (json as { products?: unknown })?.products;
  if (!Array.isArray(list)) throw new Error("Mağaza listesi beklenen biçimde değil.");
  return list.flatMap((p) => {
    const image = p?.images?.[0]?.src;
    if (typeof p?.title !== "string" || typeof image !== "string" || !isImage(image)) return [];
    // Her rengin kendi fotoğrafı: "Renk" seçeneğindeki değer → o varyanta bağlı görsel.
    const at = (p.options ?? []).findIndex((o: { name?: string } | string) => /renk|colou?r/i.test(typeof o === "string" ? o : o?.name ?? "")), colors: { name: string; image: string }[] = [];
    if (at >= 0) for (const v of p.variants ?? []) {
      const name = String(v?.[`option${at + 1}`] ?? "").replace(/\s*[[(].*?[\])]/g, "").trim(), src = v?.featured_image?.src ?? p.images.find((i: { id?: number; variant_ids?: number[] }) => i.variant_ids?.includes(v.id) || (v.image_id && i.id === v.image_id))?.src;
      if (name && typeof src === "string" && isImage(src) && !colors.some((c) => c.name === name)) colors.push({ name, image: src });
    }
    // Renk seçeneği yoksa sıradaki fotoğraflar yedektir: ilkinin arka planı temiz değilse onlardan biri kullanılır.
    const more = colors.length > 1 ? [] : p.images.slice(1, 5).map((i: { src?: unknown }) => i?.src).filter((s: unknown): s is string => typeof s === "string" && isImage(s));
    return [{ ...(colors.length > 1 ? { colors } : {}), ...(more.length ? { more } : {}), title: p.title, vendor: String(p.vendor ?? ""), type: String(p.product_type ?? ""), image, handle: String(p.handle ?? "") }];
  });
}
/** Yalnızca mağazanın görsel sunucusundan indirme yapılır. */
export function isImage(url: string): boolean { try { const u = new URL(url); return u.protocol === "https:" && (u.hostname === CDN || (u.hostname === "storage.googleapis.com" && u.pathname.startsWith("/beekod-backup-bucket/vortech/products/"))); } catch { return false; } }

/** Ek kaynaklar: kulaklık mağazalarından yalnızca ses ürünleri, üretici mağazalarından klavye, mouse ve kulaklıklar alınır. */
const EXTRA = [["https://hyperx.com", "hyperx3.json"], ["https://headphones.com", "kulaklik3.json"], ["https://fifinemicrophone.com", "fifine3.json"], ["https://www.xrades.com", "xrades.json"], ["https://www.rampage.com.tr", "rampage.json"], ["https://www.furycube.com", "furycube.json"]] as const;
const MAKERS: Record<string, string> = { "xrades.json": "Xrades", "rampage.json": "Rampage", "furycube.json": "FURYCUBE" };
/** Üretici mağazasındaki ürünün türü adından bulunur; stant, ped, tuş takımı ve mousepad gibi aksesuarlar alınmaz. */
export function ownProduct(p: Product, vendor: string): Product[] {
  const t = `${p.type} ${p.title}`; if (/keycap|kulakl[ıi]k ped|\bped[iı]\b|\bstand(?!l)|holder|bungee|switch puller/i.test(t)) return [];
  const type = /klavye|keyboard/i.test(t) ? "Keyboard" : /mouse ?pad|desk ?mat/i.test(t) ? null : /\bmouse\b|\bmice\b/i.test(t) ? "Mouse" : /kulakl|headset|headphone/i.test(t) ? "Headset" : null;
  return type ? [{ ...p, vendor, type }] : [];
}
const audioOnly = (list: Product[]) => list.filter((p) => /headset|headphone|earphone|in-ear|iem|earbud/i.test(`${p.type} ${p.title}`) && !/bundle|open box|b-stock|microphone|\bdac\b|\bamp\b|cable|stand|pads?\b|case\b/i.test(p.title)).map((p) => (/headphone|headset|earphone|in-ear|iem|earbud/i.test(p.type) ? p : { ...p, type: "Headset" }));
const keep = (p: Product) => isGear(p) && !/evo ?x/i.test(p.title) && (!/fifine/i.test(p.vendor) || /^mic/i.test(p.type) || /\bH13\b/i.test(p.title));
type Source = { url: string; file: string; map(l: Product[]): Product[] };
const SOURCES: Source[] = [
  { url: SHOP, file: "urunler3.json", map: (l) => l },
  ...EXTRA.map(([url, file]): Source => ({ url, file, map: (l) => (MAKERS[file] ? l.flatMap((p) => ownProduct(p, MAKERS[file]!)) : audioOnly(l)) })),
  ...SHOPS.map((s): Source => ({ url: s.url, file: `1-${s.file}`, map: (l) => clean(l, s) })),
];
/** Mağazası liste vermeyen markalar: modeller elle yazılır, fotoğraf satıcının (vortech.net.tr) görsel sunucusundan gelir. Bakıldı: 27.12.2026 */
const VORTECH = "https://storage.googleapis.com/beekod-backup-bucket/vortech/products/2026/02/";
export const FIXED: Product[] = ([
  ["Runner", "Keyboard", "runner-rgb-mekanik-gaming-oyuncu-klavyesi-red_699b40b8df0ec_1771782329"], ["Majesty 62", "Keyboard", "majesty-62-tuslu-rgb-tkl-mekanik-gaming-klavy_699b40dab2141_1771782363"], ["Orbiter", "Keyboard", "orbiter-rgb-mekanik-gaming-oyuncu-klavyesi-re_699b40c436097_1771782340"],
  ["Titan", "Keyboard", "titan-rgb-mekanik-gaming-oyuncu-klavyesi-q-tr_699b40d1b98b8_1771782354"], ["Striker", "Keyboard", "striker-rgb-mekanik-gaming-oyuncu-klavyesi-re_699b40ae59885_1771782319"], ["Luxor", "Mouse", "luxor-makro-atamali-gaming-gamer-rgb-oyuncu-m_699b416d3ec2b_1771782509"],
] as const).map(([name, type, file]) => ({ title: `Blueforce ${name}`, vendor: "Blueforce", type, image: `${VORTECH}${file}.jpg`, handle: `blueforce-${name.toLowerCase().replace(" ", "-")}` }));
/** ready: diskte ne varsa hemen verir; ardından mağazalar geldikçe liste büyür. Aynı anda en çok 5 mağazaya bağlanılır. */
export async function loadAll(dir: string, get: Fetch, ready: (list: Product[]) => void = () => {}, gap = 1500): Promise<Product[]> {
  const parts: Product[][] = SOURCES.map(() => []), all = () => unique([...parts.flat(), ...FIXED].filter(keep));
  // Büyük mağazalar bağlanınca süzülüp saklanır; diskteki küçük mağaza listeleri okunurken süzülür.
  const early = (i: number) => i > EXTRA.length, seen = (i: number, l: Product[]) => (early(i) ? l : SOURCES[i]!.map(l));
  await Promise.all(SOURCES.map(async ({ file }, i) => { try { const old = JSON.parse(await readFile(path.join(dir, file), "utf8")); if (Array.isArray(old.list)) parts[i] = seen(i, old.list); } catch { /* ilk açılış */ } }));
  ready(all());
  let last = 0, dirty = false; const queue = SOURCES.map((_, i) => i);
  await Promise.all([1, 2, 3, 4, 5].map(async () => { for (let i = queue.shift(); i != null; i = queue.shift()) {
    const s = SOURCES[i]!, now = seen(i, await loadProducts(dir, get, Date.now(), 100, s.url, s.file, early(i) ? s.map : undefined));
    if (!now.length || JSON.stringify(now) === JSON.stringify(parts[i])) continue;
    parts[i] = now; dirty = true; if (Date.now() - last >= gap) { last = Date.now(); dirty = false; ready(all()); }
  } }));
  const list = all(); if (dirty) ready(list); return list;
}
/** Listeyi haftada bir yeniler. İnternet yoksa eldeki listeyi, o da yoksa boş liste döner. */
export async function loadProducts(dir: string, get: Fetch, now = Date.now(), pause = 400, shop: string = SHOP, name = "urunler3.json", map: (l: Product[]) => Product[] = (l) => l): Promise<Product[]> {
  const file = path.join(dir, name);
  let old: { at: number; list: Product[] } | null = null;
  try { old = JSON.parse(await readFile(file, "utf8")); } catch { /* ilk açılış */ }
  if (old && Array.isArray(old.list) && now - old.at < WEEK) return old.list;
  try {
    const list: Product[] = [];
    for (let page = 1; page <= 20; page++) {
      const r = await get(`${shop}/products.json?limit=250&page=${page}`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`Mağaza ${r.status} döndürdü`);
      const json = await r.json(), part = parsePage(json);
      list.push(...map(part));
      if (!(json as { products: unknown[] }).products.length) break;
      await new Promise((done) => setTimeout(done, pause));
    }
    if (!list.length) throw new Error("Liste boş");
    await mkdir(dir, { recursive: true });
    await writeFile(file, JSON.stringify({ at: now, list }));
    return list;
  } catch { return Array.isArray(old?.list) ? old.list : []; }
}

export async function loadImage(dir: string, url: string, width: number, get: Fetch): Promise<string | null> {
  if (!isImage(url)) return null;
  const size = width > 500 ? 1400 : 360, u = new URL(url);
  u.searchParams.set("width", String(size));
  const file = path.join(dir, "gorseller", createHash("sha256").update(u.href).digest("hex").slice(0, 32));
  const type = (b: Buffer) => b[0] === 0x89 ? "png" : b[0] === 0xff ? "jpeg" : b.subarray(0, 4).toString() === "RIFF" ? "webp" : b.subarray(4, 12).toString().startsWith("ftypavi") ? "avif" : null;
  const wrap = (b: Buffer) => { const t = type(b); return t ? `data:image/${t};base64,${b.toString("base64")}` : null; };
  try { if ((await stat(file)).size) return wrap(await readFile(file)); } catch { /* daha indirilmedi */ }
  try {
    const r = await get(u.href, { signal: AbortSignal.timeout(20000) });
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > 15e6) return null;
    const b = Buffer.from(await r.arrayBuffer()), out = b.length <= 15e6 ? wrap(b) : null;
    if (out) { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, b); }
    return out;
  } catch { return null; }
}

/** Arkası silinmiş görseller. Büyük olanlar "b-", liste için küçük olanlar "k-" ile başlar. */
const READY = "hazir4", MAX_READY = 6000, cutFile = (dir: string, key: string) => path.join(dir, READY, `${key.startsWith("1400:") ? "b" : "k"}-${createHash("sha256").update(key).digest("hex").slice(0, 32)}`);
const readCut = async (file: string) => { const { key, data } = JSON.parse(await readFile(file, "utf8")); return typeof key === "string" && /^data:image\//.test(data) ? { key, data: data as string } : null; };
/** Son kullanılan 24 büyük görsel: ana sayfa ilk karede dolu gelsin. Çok eski olanlar ve eski yöntemle hazırlananlar silinir. */
export async function cutLoad(dir: string): Promise<Record<string, string>> {
  const at = path.join(dir, READY), out: Record<string, string> = {}; for (const old of ["hazir", "hazir2", "hazir3"]) void rm(path.join(dir, old), { recursive: true, force: true }).catch(() => undefined);
  try {
    const files = (await Promise.all((await readdir(at)).map(async (f) => ({ f, t: (await stat(path.join(at, f))).mtimeMs })))).sort((a, b) => b.t - a.t);
    for (const { f } of files.slice(MAX_READY)) await rm(path.join(at, f), { force: true });
    await Promise.all(files.filter((x) => x.f.startsWith("b-")).slice(0, 24).map(async ({ f }) => { const c = await readCut(path.join(at, f)).catch(() => null); if (c) out[c.key] = c.data; }));
  } catch { /* henüz görsel yok */ }
  return out;
}
export async function cutGet(dir: string, key: unknown): Promise<string | null> {
  if (typeof key !== "string") return null; const file = cutFile(dir, key);
  try { const c = await readCut(file), t = new Date(); if (c?.key !== key) return null; void utimes(file, t, t).catch(() => undefined); return c.data; } catch { return null; }
}
/** data boşsa yalnızca "yeni kullanıldı" diye işaretler. */
export async function cutSave(dir: string, key: unknown, data?: unknown): Promise<void> {
  if (typeof key !== "string") return; const file = cutFile(dir, key);
  try { if (data == null) { const t = new Date(); await utimes(file, t, t); } else if (typeof data === "string" && /^data:image\//.test(data) && data.length < 2e7) { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, JSON.stringify({ key, data })); } } catch { /* yer yoksa görsel bir sonraki sefer yeniden hazırlanır */ }
}
