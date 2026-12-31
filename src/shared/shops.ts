import { BRANDS, shortBrand, type Brand } from "./brands";
import DATA from "./data/shops.json";
import type { Product } from "./products";

/** Ürün listesini açık veren mağaza. brand: üreticinin kendi mağazası; yoksa birçok marka satan mağazadır ve marka addan bulunur. */
export interface Shop {
  url: string;
  file: string;
  brand?: string;
  /** Adında tür yazmayan ürünler için. */
  usual?: "Mouse" | "Keyboard";
  /** Aynı mağazada satılan kardeş markalar. */
  also?: string[];
  /** Başlıkta tanıtım sözleri de var: model adı seri adından veya ürün kodundan bulunur. */
  code?: boolean;
  /** Listesini Shopify biçiminde vermeyen mağaza: kategori sayfası → tür. */
  pages?: Record<string, ShopType>;
}
export type ShopType = "Keyboard" | "Mouse" | "Headset" | "Microphone";
export const SHOPS = DATA.makers as unknown as readonly Shop[];

const PART = /key ?caps?\b|\bcaps?\b set|switch(es)?( set| pack)?\s*$|mouse ?pads?\b|desk ?(mat|pad)|\b(mouse )?mats?\b|deskmat|skates?\b|\bfeet\b|\bgrips?\b|dongle|receiver|\bcables?\b|\bcase\b|wrist|palm rest|bundle|combo|\bstand\b|holder|bungee|puller|\blube|\bpcb\b|\bplate\b|\bfoam\b|sticker|\bbag\b|gift|mystery|test product|warranty|purchase|reimburs|deposit|replacement|\bspare|top shell|batter(y|ies)$|charger|charging dock|ear ?pads?|headband|t-shirt|hoodie|\bhat\b|numpad|macro ?pad|speaker|controller|gamepad|microphone|mikrofon|kulakl[ıi]k (standı|askısı)|bileklik|special offers|event\b|accessor|\badd[- ]?ons?\b|\bknob\b|\bcover\b|protector|\bhub\b|adapter|service|custom_product|parts?$|earmuffs?|dust|freight|dollor|backpack|sleeve|update to|white to|opener|collectible|\btest\b|sample|foams|hard shell|stream deck|\bskins?\b|refurbished|calculator|arcade stick|spacemouse|\bdac\b/i;
const MIC_EXTRA = /bundle|\+|merch|interface|mixer|headset|headphone|earbud|\barm\b|\bstand\b|filter|mount|cable|\bcase\b|windscreen|cover|adapter|receiver|sleeve|camera|speaker|karaoke system|skin|parts?\b|replacement/i;
/** Mikrofonun kendisi; kol, stant, ses kartı ve paketler değil. "Kit with Boom Arm Stand" gibi ekler ad sayılmaz. */
function isMic(title: string, type: string): boolean {
  const named = /microphone|mikrofon|\bmic\b/i.test(title) || /^(microphones?|mikrofon)$/i.test(type) || /\b(quad|solo|duo|pro)cast\b/i.test(title);
  return named && !MIC_EXTRA.test(title.replace(/\b(kit|with|w\/).*$/i, ""));
}
const PART_TYPE = /keycap|switch(es)?$|mouse ?_?(pad|mat|accessor)|accessor|\bpad$|鼠标垫|cable|bundle|combo|skates|grip|dongle|\bkit$|case|deskmat|\bparts?\b|rest|speaker|controller|gamepad/i;
/** Mağaza ürününün türü; aksesuar ve yedek parçada null. */
export function kindOf(title: string, fullType: string, usual?: Shop["usual"]): ShopType | null {
  const type = fullType.split(" > ").pop() ?? fullType;
  if (isMic(title, type)) return "Microphone";
  if (PART.test(title) || PART_TYPE.test(type)) return null;
  for (const text of [title, type]) {
    if (/keyboard|klavye/i.test(text)) return "Keyboard";
    if (/\bmouses?\b|\bmice\b|鼠标|trackball/i.test(text)) return "Mouse";
    if (/headset|headphone|headsrt|earphone|earbuds?|in-ear|kulakl[ıi]k/i.test(text)) return "Headset";
  }
  return usual ?? null;
}

/** Başlıktaki özellik sözcükleri: model adı bunlarda biter. */
const SPEC = /^(kablosuz|oyuncu|mekanik|klavye(si)?|kulaklık|manyetik|alüminyum|aluminyum|magnezyum|karbon|fiber|serisi|wireless|wired|tri|dual|three|triple|mode|modes|gaming|gamer|office|mechanical|magnetic|hall|effect|hot|hotswap|hot-swap\w*|hotswappable|rgb|argb|backlit|led|ultra-?light\w*|lightweight|light-weight|superlight-?weight|rapid|trigger|qmk|via|bluetooth|gasket|gasket-mount\w*|aluminum|aluminium|magnesium|carbon|carbon-fiber|full|full-size|compact|low|low-profile|slim|ergonomic|ergo|asymmetric\w*|symmetric\w*|ambidextrous|series|with|for|and|keyboards?|mouses?|mice|headsets?|headphones?|earphones?|earbuds?|esports?|optical|programmable|customized?|customizable|kit|barebones?|pre-?built|fully|assembled|retro|multi-?mode|tri-?mode\w*|dual-?mode\w*|switch(es)?|sensor|ultra-?low|noise|surround|usb|type-c|pc|macro|side|double-?shot|pbt|cnc|top-?mount\w*|split|\d{2,3}%|\d+(\.\d+)?k(hz)?|\d+hz|\d+-?keys?|\d+(\.\d+)?g(hz)?|\d+(\.\d+)?mm|paw\d+\w*|pixart|flagship|premium|professional|microphones?|mics?|mikrofon|condenser|dynamic|lavalier|podcast|streaming|cardioid|hybrid|(wireless\/)?(usb|xlr)(\/(usb|xlr|3\.5mm|type-c))*|\d{4,}dpi|in|-|–|—|\||\/|:|&|\+)$/i;
/** "ATTACK SHARK X82 HE 75% Rapid Trigger Gaming Keyboard" → "X82 HE". Bulunamazsa null. */
export function modelOf(title: string, brand: RegExp): string | null {
  const text = title
    .normalize("NFKC")
    .replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF®™]/gu, " ")
    .replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, " ")
    // "MAD68" hem marka hem modeldir: içinde sayı olan marka sözcüğü silinmez.
    .replace(new RegExp(brand.source, "gi"), (hit) => (/\d/.test(hit) ? hit : " "))
    .replace(/[,;:]/g, " | ")
    .replace(/\s+/g, " ")
    .trim();
  const out: string[] = [];
  for (const word of text.split(" ")) {
    if (SPEC.test(word)) {
      if (out.length) break;
      continue;
    }
    out.push(word);
    if (out.length === 6) break;
  }
  const name = out
    .join(" ")
    .replace(/^(official|new|store|x|×)\s+/i, "")
    .replace(/[\s\-–—|]+$/, "");
  return /[\p{L}\p{N}]{2}/u.test(name) || /^[\p{L}]\d$/u.test(name) ? name : null;
}

const SERIES = /\b(houyi? ?- ?m\d\w*( (plus|pro x|pro|max))?|fuxi-h\d\w*( (ultra|plus))?|huaxu-x\d|starblaze-\d|astralforce-\d|supernova-\d|m5 pro|freego( pro| \d)?|modern buds)(?![\w-])/i;
const CODE = /\b(?:hv-)?((kb|ms|gk|tw|ows|h|e|i)\d{2,4}[a-z]*(\+[a-z])?(-tur)?( (he-tur|pro-tur|pro|ultra|lite|se|v\d))?)(?![\w-])/i;
/** Klavye mouse takımları ve başka ülkeye özel tuş dizilimleri alınmaz. */
const NOT_ONE = /combo|keyboard (and )?mouse|for russia|-ru\b/i;
/** "RGB Tri-Mode Gaming Mouse MS969WB x VKS" → "MS969WB". */
function codeOf(title: string): string | null {
  const series = SERIES.exec(title)?.[1];
  if (series) return series.replace(/ ?- ?/g, "-").replace(/^houyi?-/i, "Houyi-").replace(/^m5 pro$/i, "Houyi-M5 Pro").replace(/^(fuxi|huaxu)/i, (w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase());
  return CODE.exec(title)?.[1]?.toUpperCase().replace(/( PRO)\b/, " Pro") ?? null;
}
const WITH = /\bwith (rgb )?(charging dock|fabric earmuffs?)\b/i;

const letters = (s: string): string => s.toLocaleLowerCase("en").replace(/[^\p{L}\p{N}]/gu, "");
function vendorBrand(p: Product, shop: Shop): Brand | undefined {
  if (shop.brand) return BRANDS.find((b) => b.name === shop.brand);
  const vendor = letters(p.vendor);
  const direct = vendor === "" ? undefined : BRANDS.find((b) => letters(b.name) === vendor || b.match.test(p.vendor));
  return direct ?? BRANDS.find((b) => { const at = p.title.search(b.match); return at >= 0 && at < 12; });
}
/** Mağaza listesinden yalnızca klavye, mouse, kulaklık ve mikrofonları, sade model adıyla çıkarır. */
export function cleanShop(list: readonly Product[], shop: Shop): Product[] {
  return list.flatMap((p) => {
    const main = vendorBrand(p, shop);
    if (!main) return [];
    const rest = p.title.replace(main.match, "").trim().slice(0, 12);
    const brand = BRANDS.find((b) => shop.also?.includes(b.name) && b.match.test(rest)) ?? main;
    const type = kindOf(shop.code ? p.title.replace(WITH, " ") : p.title, p.type, shop.usual);
    const model = type && (shop.code ? (NOT_ONE.test(p.title) ? null : (codeOf(p.title) ?? modelOf(p.title, brand.match))) : modelOf(p.title, brand.match));
    return type && model ? [{ ...p, vendor: brand.name, type, title: `${shortBrand(brand)} ${model}` }] : [];
  });
}

const BY_VENDOR = new Map<string, Brand>(BRANDS.flatMap((b) => [[letters(b.name), b], [`${letters(b.name)}esports`, b]] as [string, Brand][]));
const typeLetter = (type: string): string => (/headphone|headset|earphone|iem|ear/i.test(type) ? "h" : /^mi[ck]/i.test(type) ? "c" : (type[0]?.toLowerCase() ?? ""));
/** Aynı markanın aynı modeli birden çok mağazada varsa ilk gelen kalır. */
export function unique(list: readonly Product[]): Product[] {
  const seen = new Set<string>();
  return list.filter((p) => {
    const vendor = letters(p.vendor);
    const brand = BY_VENDOR.get(vendor);
    const key = `${typeLetter(p.type)}|${brand?.id ?? vendor}|${letters((brand && modelOf(p.title, brand.match)) ?? p.title)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
