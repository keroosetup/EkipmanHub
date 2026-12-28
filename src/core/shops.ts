import { BRANDS } from "./catalog";
import type { Product } from "./products";

/** Ürün listesini açık veren mağazalar. brand: üreticinin kendi mağazası; yoksa birçok marka satan mağazadır ve marka addan bulunur. */
export interface Shop { url: string; file: string; brand?: string; /** Adında tür yazmayan ürünler için. */ usual?: "Mouse" | "Keyboard"; /** Aynı mağazada satılan kardeş markalar. */ also?: string[] }
const own = (host: string, brand: string, usual?: Shop["usual"]): Shop => ({ url: `https://${host}`, file: `m-${brand.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`, brand, ...(usual ? { usual } : {}) });
export const SHOPS: readonly Shop[] = [
  own("lamzu.com", "Lamzu"), own("www.wlmouse.com", "WLMouse"), own("www.pulsar.gg", "Pulsar"), own("ninjutso.com", "Ninjutso"), own("finalmouse.com", "Finalmouse", "Mouse"), own("www.g-wolves.com", "G-Wolves", "Mouse"),
  own("www.keychron.com", "Keychron"), { ...own("epomaker.com", "EPOMAKER"), also: ["AULA"] }, { ...own("attackshark.com", "Attack Shark"), also: ["AJAZZ"] }, own("www.yunzii.com", "Yunzii"), own("www.melgeek.com", "MelGeek"), own("drunkdeer.com", "DrunkDeer", "Keyboard"),
  own("rkgamingstore.com", "Royal Kludge"), own("www.redragonshop.com", "Redragon"), own("www.gloriousgaming.com", "Glorious"), own("hitscan.com", "Hitscan"), { ...own("atk.store", "ATK"), also: ["VXE", "Velota"] }, { ...own("vgnlab.com", "VGN"), also: ["VXE"] }, own("www.mchose.store", "MCHOSE"),
  own("www.lofree.co", "Lofree"), own("iqunix.com", "IQUNIX", "Keyboard"), own("pwnage.com", "Pwnage"), own("gamakay.com", "Gamakay"), own("kbdfans.com", "KBDfans"), own("chilkey.com", "Chilkey"), own("wobkey.com", "WOBKEY", "Keyboard"),
  own("womierkeyboard.com", "Womier"), own("www.xvxchannel.com", "XVX"), own("www.scyrox.com", "Scyrox"), own("waizowl.com", "Waizowl"), own("arbiterstudio.com", "Arbiter Studio"), own("www.audeze.com", "Audeze"), own("www.maono.com", "Maono"), own("hyperx.com", "HyperX"), own("fifinemicrophone.com", "FIFINE"), own("fantechworld.com", "Fantech"),
  { url: "https://computerlounge.co.nz/collections/peripherals", file: "s-computerlounge.json" }, { url: "https://mechkeys.com", file: "s-mechkeys.json" }, { url: "https://whatgeek.com", file: "s-whatgeek.json" }, { url: "https://ulugames.com.tr", file: "s-ulugames.json" },
];

const PART = /key ?caps?\b|\bcaps?\b set|switch(es)?( set| pack)?\s*$|mouse ?pads?\b|desk ?(mat|pad)|\b(mouse )?mats?\b|deskmat|skates?\b|\bfeet\b|\bgrips?\b|dongle|receiver|\bcables?\b|\bcase\b|wrist|palm rest|bundle|combo|\bstand\b|holder|bungee|puller|\blube|\bpcb\b|\bplate\b|\bfoam\b|sticker|\bbag\b|gift|mystery|test product|warranty|purchase|reimburs|deposit|replacement|\bspare|top shell|batter(y|ies)$|charger|charging dock|ear ?pads?|headband|t-shirt|hoodie|\bhat\b|numpad|macro ?pad|speaker|controller|gamepad|microphone|mikrofon|kulakl[ıi]k (standı|askısı)|bileklik|special offers|event\b|accessor|\badd[- ]?ons?\b|\bknob\b|\bcover\b|protector|\bhub\b|adapter|service|custom_product|parts?$|earmuffs?|dust|freight|dollor|backpack|sleeve|update to|white to|opener|collectible|\btest\b|sample|foams|hard shell|stream deck|\bskins?\b|refurbished|calculator|arcade stick|spacemouse|\bdac\b/i;
/** Mikrofonun kendisi; kol, stant, ses kartı ve paketler değil. "Kit with Boom Arm Stand" gibi ekler ad sayılmaz. */
const isMic = (title: string, type: string): boolean => (/microphone|mikrofon|\bmic\b/i.test(title) || /^(microphones?|mikrofon)$/i.test(type) || /\b(quad|solo|duo|pro)cast\b/i.test(title)) && !/bundle|\+|merch|interface|mixer|headset|headphone|earbud|\barm\b|\bstand\b|filter|mount|cable|\bcase\b|windscreen|cover|adapter|receiver|sleeve|camera|speaker|karaoke system|skin|parts?\b|replacement/i.test(title.replace(/\b(kit|with|w\/).*$/i, ""));
/** Mağaza ürününün türü; aksesuar ve yedek parçada null. */
export function kindOf(title: string, type: string, usual?: string): "Keyboard" | "Mouse" | "Headset" | "Microphone" | null {
  type = type.split(" > ").pop()!;
  if (isMic(title, type)) return "Microphone";
  if (PART.test(title) || /keycap|switch(es)?$|mouse ?_?(pad|mat|accessor)|accessor|\bpad$|鼠标垫|cable|bundle|combo|skates|grip|dongle|\bkit$|case|deskmat|\bparts?\b|rest|speaker|controller|gamepad/i.test(type)) return null;
  for (const t of [title, type]) { if (/keyboard|klavye/i.test(t)) return "Keyboard"; if (/\bmouses?\b|\bmice\b|鼠标|trackball/i.test(t)) return "Mouse"; if (/headset|headphone|headsrt|earphone|earbuds?|in-ear|kulakl[ıi]k/i.test(t)) return "Headset"; }
  return (usual as "Mouse" | "Keyboard" | undefined) ?? null;
}
const SPEC = /^(kablosuz|oyuncu|mekanik|klavye(si)?|kulaklık|manyetik|alüminyum|aluminyum|magnezyum|karbon|fiber|serisi|wireless|wired|tri|dual|three|triple|mode|modes|gaming|gamer|office|mechanical|magnetic|hall|effect|hot|hotswap|hot-swap\w*|hotswappable|rgb|argb|backlit|led|ultra-?light\w*|lightweight|light-weight|superlight-?weight|rapid|trigger|qmk|via|bluetooth|gasket|gasket-mount\w*|aluminum|aluminium|magnesium|carbon|carbon-fiber|full|full-size|compact|low|low-profile|slim|ergonomic|ergo|asymmetric\w*|symmetric\w*|ambidextrous|series|with|for|and|keyboards?|mouses?|mice|headsets?|headphones?|earphones?|earbuds?|esports?|optical|programmable|customized?|customizable|kit|barebones?|pre-?built|fully|assembled|retro|multi-?mode|tri-?mode\w*|dual-?mode\w*|switch(es)?|sensor|ultra-?low|noise|surround|usb|type-c|pc|macro|side|double-?shot|pbt|cnc|top-?mount\w*|split|\d{2,3}%|\d+(\.\d+)?k(hz)?|\d+hz|\d+-?keys?|\d+(\.\d+)?g(hz)?|\d+(\.\d+)?mm|paw\d+\w*|pixart|flagship|premium|professional|microphones?|mics?|mikrofon|condenser|dynamic|lavalier|podcast|streaming|cardioid|hybrid|(wireless\/)?(usb|xlr)(\/(usb|xlr|3\.5mm|type-c))*|\d{4,}dpi|in|-|–|—|\||\/|:|&|\+)$/i;
/** "ATTACK SHARK X82 HE 75% Rapid Trigger Gaming Keyboard" → "X82 HE". Bulunamazsa null. */
export function modelOf(title: string, brand: RegExp): string | null {
  const text = title.normalize("NFKC").replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF®™]/gu, " ").replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, " ").replace(new RegExp(brand.source, "gi"), (m) => (/\d/.test(m) ? m : " ")).replace(/[,;:]/g, " | ").replace(/\s+/g, " ").trim();
  const words = text.split(" "), out: string[] = [];
  for (const w of words) { if (SPEC.test(w)) { if (out.length) break; continue; } out.push(w); if (out.length === 6) break; }
  const name = out.join(" ").replace(/^(official|new|store|x|×)\s+/i, "").replace(/[\s\-–—|]+$/, "");
  return /[\p{L}\p{N}]{2}/u.test(name) || /^[\p{L}]\d$/u.test(name) ? name : null;
}
const flat = (s: string) => s.toLocaleLowerCase("en").replace(/[^\p{L}\p{N}]/gu, "");
/** Mağaza listesinden yalnızca klavye, mouse ve kulaklıkları, sade model adıyla çıkarır. */
export function clean(list: readonly Product[], shop: Shop): Product[] {
  return list.flatMap((p) => {
    const main = shop.brand ? BRANDS.find((b) => b.name === shop.brand) : BRANDS.find((b) => flat(p.vendor) !== "" && (flat(b.name) === flat(p.vendor) || b.match.test(p.vendor))) ?? BRANDS.find((b) => { const at = p.title.search(b.match); return at >= 0 && at < 12; });
    if (!main) return []; const brand = (shop.also && BRANDS.find((b) => shop.also!.includes(b.name) && b.match.test(p.title.replace(main.match, "").trim().slice(0, 12)))) ?? main;
    const type = kindOf(p.title, p.type, shop.usual), model = type && modelOf(p.title, brand.match); if (!type || !model) return [];
    return [{ ...p, vendor: brand.name, type, title: `${brand.name.split(" / ")[0]} ${model}` }];
  });
}
const byVendor = new Map(BRANDS.flatMap((b) => [[flat(b.name), b], [`${flat(b.name)}esports`, b]] as const));
/** Aynı markanın aynı modeli birden çok mağazada varsa ilk gelen kalır. */
export function unique(list: readonly Product[]): Product[] {
  const seen = new Set<string>();
  return list.filter((p) => { const v = flat(p.vendor), b = byVendor.get(v), k = `${/headphone|headset|earphone|iem|ear/i.test(p.type) ? "h" : /^mi[ck]/i.test(p.type) ? "c" : p.type[0]?.toLowerCase()}|${b?.id ?? v}|${flat((b && modelOf(p.title, b.match)) ?? p.title)}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
