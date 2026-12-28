import type { Category } from "./types";
/** Mağaza listesindeki bir ürün. Görselin kendisi değil adresi tutulur. */
export interface Product { title: string; vendor: string; type: string; image: string; handle: string; /** İlk fotoğraf temizlenemezse denenecek yedekler. */ more?: string[]; colors?: { name: string; image: string }[] }

const GENERIC = /^(wireless|kablosuz|mouse|keyboard|klavye|klavyesi|gaming|dongle|receiver|usb|device|dragonfly|blazing|sky|aluminyum|alüminyum|magnezyum|karbon|fiber|series|serisi|mekanik|lightweight|ultra|office|mechanical|magnetic|keyboards|oyuncu|kulaklık|kulaklik|iem|fgg|esports|headset|headsets|headphone|headphones|earphone|earphones|in|ear|monitor|monitors|black|white|audio|usb|c|ampligame|wired|rgb|pc|official)$/;
export function coreTokens(name: string, brand: string): string[] {
  const words = (t: string) => t.toLocaleLowerCase("en").replace(/\([^)]*\)/g, " ").replace(/\b(1|2|4|8)k\b|\b2\.4 ?g(hz)?\b/g, " ").replace(/([a-z])(\d)/g, "$1 $2").replace(/(\d)([a-z])/g, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const own = new Set([...words(brand), "madlions"]);
  return [...new Set(words(name).filter((w) => !own.has(w) && !GENERIC.test(w)))];
}
export const TYPE: Partial<Record<Category, RegExp>> = { mouse: /^(mouse|mice)$/i, keyboard: /^keyboard$/i, audio: /headphone|headset|earphone|earbud|in-ear|\biem\b|kulakl/i, mic: /^(microphones?|mikrofon)$/i };
/** Aynı markanın mousepad, tuş kapağı, kasa fanı, ses kartı gibi ürünleri: ne listede görünür ne de fotoğrafı iner. */
const NOT_GEAR = /mouse ?pads?\b|desk ?(mat|pad)|key ?caps?\b|tuş takımı|tuş kapağı|\bpcb\b|\bplate\b|barebone case|ses kart|\bdac\/amp\b|\bgrip|skate|\bfeet\b|(receiver|dongle|cable|\bcase|\bkablosu?|\bswitch(es)?)\s*$|\bstand(ı|\b)|askı|bileklik|\bfan(ı|\b)|\bped(i|\b)|kılıf|çanta/i;
export const isGear = (p: Product): boolean => Object.values(TYPE).some((t) => t.test(p.type)) && !NOT_GEAR.test(p.title);
const flat = (s: string) => s.toLocaleLowerCase("en").replace(/[^\p{L}\p{N}]/gu, "");
export const sameBrand = (p: Product, brand: string): boolean => { const b = flat(brand), v = flat(p.vendor); if (b === "blue" && v === "blueforce") return false; return v === b || v === `${b}esports` || flat(p.title).startsWith(b) || (b === "fggmadlions" && v === "fgg"); };

const SWATCH: [RegExp, string][] = [[/beyaz|white|kar\b|snow/i, "#f4f4f2"], [/siyah|black|stealth|shadow|obsidian/i, "#17181b"], [/gümüş|silver/i, "#b9bec6"], [/gri|gr[ae]y|titanyum|titanium|gunmetal/i, "#7d838c"], [/lacivert|navy/i, "#1f3564"], [/mavi|blue|cyan|aqua/i, "#3b82d9"], [/turkuaz|mint|teal/i, "#4cc4b0"], [/yeşil|green|lime/i, "#4c9f57"], [/pembe|pink|sakura/i, "#f09bbd"], [/mor\b|purple|violet|lila/i, "#8a5cc9"], [/kırmızı|\bred\b|crimson/i, "#cf3b3b"], [/turuncu|orange/i, "#e98a35"], [/sarı|yellow/i, "#ecc93c"], [/altın|gold/i, "#cfa84e"], [/kahve|brown/i, "#7a5236"], [/krem|bej|cream|beige/i, "#e8dcc2"]];
/** Renk adından düğme rengi; bilinmeyen adda null döner ve küçük fotoğraf gösterilir. */
export const swatch = (name: string): string | null => SWATCH.find(([r]) => r.test(name))?.[1] ?? null;
export const inColor = (p: Product, color: string | undefined): Product => { const c = p.colors?.find((x) => x.name === color); return c ? { ...p, image: c.image } : p; };
/** Özelliklerle dolu mağaza başlığından model adını çıkarır: "ZENITH PRO - 4000 Hz Kablosuz…" → "Rampage ZENITH PRO". */
function modelName(p: Product): string | null {
  if (/^furycube$/i.test(p.vendor)) return p.title.replace(/\b(ultra[ -]?lightweight|lightweight|wireless|gaming|office|silent|mechanical(-feel)?|hall effect|magnetic|switch|keyboards?|mouse|with swappable battery)\b/gi, " ").replace(/\s+/g, " ").trim();
  if (!/^rampage$/i.test(p.vendor)) return null;
  const head = /^(.{2,30}?)\s+-\s/.exec(p.title)?.[1] ?? p.title.split(/\s+(?=(?:makrolu|rgb|\d+ ?dpi|\d+ (?:makro|tuşlu)|kablosuz|bluetooth|hot swap|us layout|red|blue|brown|usb|type-c|rainbow|gökkuşağı|3[.,]5 ?mm|7\.1|tws|oyuncu|mekanik|low profile|bilek|siyah|beyaz|combo|değiştirilebilir|sessiz)(?:\s|$|[-/]))/i)[0]!;
  return /^(kablosuz|rgb|siyah|beyaz)/i.test(head) ? null : `Rampage ${head.replace(/^rampage\s+/i, "")}`;
}
export const shortTitle = (p: Product): string => modelName(p) ?? p.title.replace(/\s*\([^)]*\)/g, "").replace(/\s+(Wireless Mouse|Alüminyum Klavye|Mekanik Klavye|Klavye|Mouse|IEM Kulaklık|Kulaklık)$/i, "").trim();

/** "MAD68 HE V2" → 2, "MAD68 HE" → 1. İki haneli olan (V75) sürüm değil modeldir. */
export const versionOf = (name: string): number => Number(/(?<![a-z])v ?(\d)(?![\d.])/i.exec(name)?.[1] ?? 1);
/** Tek ilanda iki boy: "MAD60/68" → "MAD60" ve "MAD68". */
const sizes = (title: string): string[] => { const m = /(\d{2,3})\/(\d{2,3})(?!\d)/.exec(title); return m ? [m[1]!, m[2]!].map((n) => title.replace(m[0], n)) : [title]; };

/**
 * Takılı modelin ürününü bulur. Yanlış model göstermektense hiç göstermez:
 * iki addan biri diğerini kapsamalı (R1 Pro Max ⊃ "Dragonfly R1" gibi) ve ilk model kelimesi aynı olmalı.
 */
export function matchProduct(list: readonly Product[], device: { name: string; brand: string | null; category: Category }): Product | null {
  const type = TYPE[device.category], brand = device.brand;
  if (!type || !brand) return null;
  const model = coreTokens(device.name, brand);
  if (!model.length) return null;
  let best: { p: Product; cost: number } | null = null;
  for (const p of list) {
    if (!p.image || /evo ?x/i.test(p.title) || !type.test(p.type) || !sameBrand(p, brand)) continue;
    // V2 ile ilk sürüm ayrı üründür: birinin fotoğrafı ötekinde gösterilmez.
    if (versionOf(p.title) !== versionOf(device.name)) continue;
    const both = sizes(p.title); for (const title of both) {
    const t = coreTokens(title, brand);
    if (t[0] !== model[0]) continue;
    // Ortak ilan yalnızca düz modeli anlatır; MAD68 Pro, Light ve R başka klavyelerdir.
    if (both.length > 1 && model.some((x) => x !== "he" && !t.includes(x))) continue;
    const missing = model.filter((x) => !t.includes(x)).length, extra = t.filter((x) => !model.includes(x)).length;
    if (missing && extra) continue;
    // Yalnızca tek harf ortaksa ("R" gibi) yetmez: model numarası da tutmalı.
    if (missing && t.length < 2) continue;
    const cost = missing * 3 + extra;
    // Cihaz kendini kısa adla tanıtınca ("Beast G") boylardan Max olanı öne alınır; kullanıcı kartta değiştirebilir.
    if (!best || cost < best.cost || (cost === best.cost && t.includes("max") && !model.includes("max") && !coreTokens(best.p.title, brand).includes("max"))) best = { p, cost };
    }
  }
  return best?.p ?? null;
}
