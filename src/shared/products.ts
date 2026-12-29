import { asText, isDict, listOf, type Parser } from "./parse";
import type { Category } from "./types";

/** Mağaza listesindeki bir ürün. Görselin kendisi değil adresi tutulur. */
export interface Product {
  title: string;
  vendor: string;
  type: string;
  image: string;
  handle: string;
  /** İlk fotoğraf temizlenemezse denenecek yedekler. */
  more?: string[];
  colors?: ProductColor[];
}
export interface ProductColor {
  name: string;
  image: string;
}

const asColor: Parser<ProductColor> = (x) => (isDict(x) && typeof x.name === "string" && typeof x.image === "string" ? { name: x.name, image: x.image } : undefined);
/** Kayıttan veya diskten okunan ürün. */
export const asProduct: Parser<Product> = (x) => {
  if (!isDict(x) || typeof x.title !== "string" || typeof x.image !== "string") return undefined;
  const more = listOf(asText)(x.more);
  const colors = listOf(asColor)(x.colors);
  return {
    title: x.title,
    vendor: asText(x.vendor) ?? "",
    type: asText(x.type) ?? "",
    image: x.image,
    handle: asText(x.handle) ?? "",
    ...(more?.length ? { more } : {}),
    ...(colors?.length ? { colors } : {}),
  };
};

/** Model adı sayılmayan sözcükler. */
const GENERIC = /^(wireless|kablosuz|mouse|keyboard|klavye|klavyesi|gaming|dongle|receiver|usb|device|dragonfly|blazing|sky|aluminyum|alüminyum|magnezyum|karbon|fiber|series|serisi|mekanik|lightweight|ultra|office|mechanical|magnetic|keyboards|oyuncu|kulaklık|kulaklik|iem|fgg|esports|headset|headsets|headphone|headphones|earphone|earphones|in|ear|monitor|monitors|black|white|audio|usb|c|ampligame|wired|rgb|pc|official)$/;
const letters = (s: string): string => s.toLocaleLowerCase("en").replace(/[^\p{L}\p{N}]/gu, "");

function tokens(text: string): string[] {
  return text
    .toLocaleLowerCase("en")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(1|2|4|8)k\b|\b2\.4 ?g(hz)?\b/g, " ")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
/** "ATK RS7 Air Kablosuz Klavye" → ["rs", "7", "air"] */
export function coreTokens(name: string, brand: string): string[] {
  const own = new Set([...tokens(brand), "madlions"]);
  return [...new Set(tokens(name).filter((w) => !own.has(w) && !GENERIC.test(w)))];
}

export const TYPE: Partial<Record<Category, RegExp>> = {
  mouse: /^(mouse|mice)$/i,
  keyboard: /^keyboard$/i,
  audio: /headphone|headset|earphone|earbud|in-ear|\biem\b|kulakl/i,
  mic: /^(microphones?|mikrofon)$/i,
};
export const isType = (category: Category, type: string): boolean => TYPE[category]?.test(type) ?? false;
/** Aynı markanın mousepad, tuş kapağı, kasa fanı, ses kartı gibi ürünleri: ne listede görünür ne de fotoğrafı iner. */
const NOT_GEAR = /mouse ?pads?\b|desk ?(mat|pad)|key ?caps?\b|tuş takımı|tuş kapağı|\bpcb\b|\bplate\b|barebone case|ses kart|\bdac\/amp\b|\bgrip|skate|\bfeet\b|(receiver|dongle|cable|\bcase|\bkablosu?|\bswitch(es)?)\s*$|\bstand(ı|\b)|askı|bileklik|\bfan(ı|\b)|\bped(i|\b)|kılıf|çanta/i;
export const isGear = (p: Product): boolean => Object.values(TYPE).some((t) => t.test(p.type)) && !NOT_GEAR.test(p.title);

export function sameBrand(p: Product, brand: string): boolean {
  const wanted = letters(brand);
  const vendor = letters(p.vendor);
  if (wanted === "blue" && vendor === "blueforce") return false;
  return vendor === wanted || vendor === `${wanted}esports` || letters(p.title).startsWith(wanted) || (wanted === "fggmadlions" && vendor === "fgg");
}

const SWATCHES: readonly (readonly [RegExp, string])[] = [
  [/beyaz|white|kar\b|snow/i, "#f4f4f2"],
  [/siyah|black|stealth|shadow|obsidian/i, "#17181b"],
  [/gümüş|silver/i, "#b9bec6"],
  [/gri|gr[ae]y|titanyum|titanium|gunmetal/i, "#7d838c"],
  [/lacivert|navy/i, "#1f3564"],
  [/mavi|blue|cyan|aqua/i, "#3b82d9"],
  [/turkuaz|mint|teal/i, "#4cc4b0"],
  [/yeşil|green|lime/i, "#4c9f57"],
  [/pembe|pink|sakura/i, "#f09bbd"],
  [/mor\b|purple|violet|lila/i, "#8a5cc9"],
  [/kırmızı|\bred\b|crimson/i, "#cf3b3b"],
  [/turuncu|orange/i, "#e98a35"],
  [/sarı|yellow/i, "#ecc93c"],
  [/altın|gold/i, "#cfa84e"],
  [/kahve|brown/i, "#7a5236"],
  [/krem|bej|cream|beige/i, "#e8dcc2"],
];
/** Renk adından düğme rengi; bilinmeyen adda null döner ve küçük fotoğraf gösterilir. */
export const swatch = (name: string): string | null => SWATCHES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
export function inColor(p: Product, color: string | undefined): Product {
  const hit = p.colors?.find((c) => c.name === color);
  return hit ? { ...p, image: hit.image } : p;
}

/** Özelliklerle dolu mağaza başlığından model adını çıkarır: "ZENITH PRO - 4000 Hz Kablosuz…" → "Rampage ZENITH PRO". */
function modelName(p: Product): string | null {
  if (/^furycube$/i.test(p.vendor)) {
    return p.title
      .replace(/\b(ultra[ -]?lightweight|lightweight|wireless|gaming|office|silent|mechanical(-feel)?|hall effect|magnetic|switch|keyboards?|mouse|with swappable battery)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (!/^rampage$/i.test(p.vendor)) return null;
  const head = /^(.{2,30}?)\s+-\s/.exec(p.title)?.[1] ?? p.title.split(/\s+(?=(?:makrolu|rgb|\d+ ?dpi|\d+ (?:makro|tuşlu)|kablosuz|bluetooth|hot swap|us layout|red|blue|brown|usb|type-c|rainbow|gökkuşağı|3[.,]5 ?mm|7\.1|tws|oyuncu|mekanik|low profile|bilek|siyah|beyaz|combo|değiştirilebilir|sessiz)(?:\s|$|[-/]))/i)[0] ?? "";
  return /^(kablosuz|rgb|siyah|beyaz)/i.test(head) ? null : `Rampage ${head.replace(/^rampage\s+/i, "")}`;
}
export const shortTitle = (p: Product): string =>
  modelName(p) ??
  p.title
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s+(Wireless Mouse|Alüminyum Klavye|Mekanik Klavye|Klavye|Mouse|IEM Kulaklık|Kulaklık)$/i, "")
    .trim();

/** "MAD68 HE V2" → 2, "MAD68 HE" → 1. İki haneli olan (V75) sürüm değil modeldir. */
export const versionOf = (name: string): number => Number(/(?<![a-z])v ?(\d)(?![\d.])/i.exec(name)?.[1] ?? 1);
/** Tek ilanda iki boy: "MAD60/68" → "MAD60" ve "MAD68". */
function sizes(title: string): string[] {
  const m = /(\d{2,3})\/(\d{2,3})(?!\d)/.exec(title);
  return m?.[1] && m[2] ? [title.replace(m[0], m[1]), title.replace(m[0], m[2])] : [title];
}

/**
 * Takılı modelin ürününü bulur. Yanlış model göstermektense hiç göstermez:
 * iki addan biri diğerini kapsamalı (R1 Pro Max ⊃ "Dragonfly R1" gibi) ve ilk model kelimesi aynı olmalı.
 */
export function matchProduct(list: readonly Product[], device: { name: string; brand: string | null; category: Category }): Product | null {
  const { brand } = device;
  if (!TYPE[device.category] || !brand) return null;
  const model = coreTokens(device.name, brand);
  if (!model.length) return null;
  const version = versionOf(device.name);
  let best: { product: Product; cost: number; max: boolean } | null = null;
  for (const p of list) {
    if (!p.image || /evo ?x/i.test(p.title) || !isType(device.category, p.type) || !sameBrand(p, brand)) continue;
    // V2 ile ilk sürüm ayrı üründür: birinin fotoğrafı ötekinde gösterilmez.
    if (versionOf(p.title) !== version) continue;
    const variants = sizes(p.title);
    const max = coreTokens(p.title, brand).includes("max");
    for (const title of variants) {
      const words = coreTokens(title, brand);
      if (words[0] !== model[0]) continue;
      // Ortak ilan yalnızca düz modeli anlatır; MAD68 Pro, Light ve R başka klavyelerdir.
      if (variants.length > 1 && model.some((w) => w !== "he" && !words.includes(w))) continue;
      const missing = model.filter((w) => !words.includes(w)).length;
      const extra = words.filter((w) => !model.includes(w)).length;
      if (missing && extra) continue;
      // Yalnızca tek harf ortaksa ("R" gibi) yetmez: model numarası da tutmalı.
      if (missing && words.length < 2) continue;
      const cost = missing * 3 + extra;
      // Cihaz kendini kısa adla tanıtınca ("Beast G") boylardan Max olanı öne alınır; kullanıcı kartta değiştirebilir.
      const preferMax = !!best && cost === best.cost && words.includes("max") && !model.includes("max") && !best.max;
      if (!best || cost < best.cost || preferMax) best = { product: p, cost, max };
    }
  }
  return best?.product ?? null;
}
