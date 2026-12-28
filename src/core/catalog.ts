import { tx } from "./dil";
import type { Category } from "./types";

export type BrandKind = "device" | "wired";
export interface Brand { id: string; name: string; categories: Category[]; kind: BrandKind; match: RegExp; vids: number[]; global?: boolean }

const M: Category[] = ["mouse"], K: Category[] = ["keyboard"], A: Category[] = ["audio"], MIC: Category[] = ["mic"], AM: Category[] = ["audio", "mic"];
const MK: Category[] = ["mouse", "keyboard"], MKA: Category[] = ["mouse", "keyboard", "audio"], ALL: Category[] = ["mouse", "keyboard", "audio", "mic"];

/**
 * Yalnızca klavye, mouse, kulaklık veya mikrofon üreten markalar. Mousepad, switch, keycap, kasa, ekran ve kontrolcü markaları alınmaz.
 * kind: "wired" = yalnızca 3,5 mm kulaklık üretir; bilgisayara ayar bağlantısı kurmaz, ses ayarı uygulamadan yapılır.
 */
const rows: [string, Category[], BrandKind, number[]?][] = [
  ["7Hz", A, "device"], ["AFUL", A, "wired"],
  ["Angry Miao", MK, "device"], ["Arbiter Studio", MK, "device"], ["ARYE", M, "device"],
  ["ATK", MKA, "device"],
  ["Celest", A, "wired"], ["Cherry", MK, "device", [0x046a]], ["Chilkey", MK, "device"],
  ["Darmoshark", MK, "device"], ["DrunkDeer", K, "device", [0x352d]], ["DUNU", A, "device"],
  ["EarAcoustic", A, "wired"], ["EPOMAKER", MKA, "device"], ["EPZ", A, "wired"],
  ["Fantech", ALL, "device"], ["FGG Madlions", K, "device"], ["Finalmouse", MK, "device", [0x361d]],
  ["FLYDIGI", K, "device"], ["Gamepower", MKA, "device"],
  ["GEONWORKS", K, "device"], ["G-Wolves", M, "device", [0x33e4]],
  ["Hitscan", M, "device"], ["IPI", M, "device"],
  ["KBDfans", K, "device"], ["KEFINE", A, "wired"],
  ["Kiwi Ears", A, "device"],
  ["Lamzu", M, "device", [0x37b0]], ["LETSHUOER", A, "device"], ["Lofree", MK, "device"], ["LUMINKEY", K, "device"],
  ["Maono", AM, "device"], ["MCHOSE", MKA, "device", [0x3837]], ["MelGeek", K, "device"], ["Melody Wings", A, "wired"],
  ["Moondrop", A, "device"],
  ["NiceHCK", A, "device"], ["Ninjutso", M, "device"], ["Nuphy", K, "device", [0x19f5]],
  ["Orbitalworks", M, "device"], ["Owlab", K, "device"],
  ["Pulsar", MK, "device", [0x3710]], ["Pwnage", M, "device"],
  ["QoA", A, "wired"], ["RAWM", M, "device"],
  ["Scyrox", M, "device"], ["SIMGOT", A, "device"], ["Sikakeyb", K, "device"], ["Swagkey", K, "device"],
  ["TANCHJIM", A, "device"], ["TANGZU", A, "wired"], ["Teevolution", M, "device"], ["THIEAUDIO", A, "wired"], ["Tipsy", A, "wired"],
  ["Valkyrie", MK, "device"], ["Velota", K, "device"], ["VXE", MK, "device"],
  ["Waizowl", M, "device"], ["WALLHACK", MK, "device"], ["WEIKAV", K, "device"], ["Keydous", K, "device"], ["NIZ", K, "device"],
  ["WLMouse", MK, "device", [0x36a7]], ["WOBKEY", K, "device"], ["Womier", K, "device"], ["Wraith", MK, "device"], ["Wuque Studio", K, "device"],
  ["XENNS", A, "wired"], ["XVX", MK, "device"], ["Yunzii", K, "device"],
  ["Zaopin", M, "device"], ["ZiiGaat", A, "wired"], ["Zirnex", K, "device"],
];
const globals: typeof rows = [
  ["Razer", ALL, "device", [0x1532]], ["Logitech G", ALL, "device", [0x046d]],
  ["SteelSeries", ALL, "device", [0x1038]], ["Corsair", MKA, "device", [0x1b1c]],
  ["HyperX", ALL, "device", [0x0951]], ["ASUS ROG", ALL, "device", [0x0b05]],
  ["Zowie", M, "device", [0x1af3]], ["Endgame Gear", MK, "device", [0x3367]], ["Akko", MK, "device"],
  ["Keychron", MK, "device", [0x3434]], ["Glorious", MKA, "device", [0x3794]], ["Varmilo", K, "device"], ["Leopold", K, "device"],
  ["Turtle Beach / ROCCAT", MKA, "device", [0x10f5, 0x1e7d]],
];
/** Türkiye'de ve dünyada yaygın diğer markalar. Numara yalnızca markaya özel olduğu bilinenlerde var; diğerleri USB'deki adından tanınır. */
const more: typeof rows = [
  ...["Hawk", "Xrades", "Quantum Gaming", "Ulugames", "Everest", "Havit", "James Donkey", "Monster", "Dark", "Inca", "Frisby", "Snopy", "Hadron", "Marvo", "Onikuma", "Tronsmart", "T-Dagger", "Xtrike Me", "Zalman", "Thermaltake", "Machenike", "Motospeed", "Dareu", "EDIFIER HECATE", "Gamdias", "Cougar", "Mars Gaming", "Krom", "Philips Evnia", "Sharkoon", "Genesis"].map((n): (typeof rows)[number] => [n, MKA, "device"]),
  ...["Rampage", "Redragon", "MSI"].map((n): (typeof rows)[number] => [n, ALL, "device"]),
  ["A4Tech / Bloody", MKA, "device", [0x09da]], ["Rapoo", MKA, "device", [0x24ae]], ["Cooler Master", MKA, "device", [0x2516]], ["Microsoft", MK, "device", [0x045e]], ["Lenovo", MKA, "device", [0x17ef]], ["Dell", MKA, "device", [0x413c]], ["HP / OMEN", MKA, "device", [0x03f0]], ["Trust", ALL, "device", [0x145f]], ["Genius", MKA, "device", [0x0458]],
  ["Smailwolf", M, "device"], ["FURYCUBE", MK, "device"], ["Blueforce", MK, "device"],
  ["Wooting", K, "device", [0x31e3]], ["VAXEE", M, "device", [0x3057]],
  ...["AULA", "Attack Shark", "AJAZZ", "Ninjutso", "Incott", "Delux", "Machenike", "Xiaomi", "Huawei", "Skyloong", "CoolKiller", "Durgod", "Thunderobot", "Newmen", "Xinmeng", "8BitDo", "GravaStar", "Royalaxe"].map((n): (typeof rows)[number] => [n, MK, "device"]),
  ...["Royal Kludge", "NuPhy", "MonsGeek", "Ducky", "Drop", "Das Keyboard", "IQUNIX", "Epomaker", "Meletrix", "Redmagic", "Mountain", "Vortex", "Filco", "Realforce", "HHKB", "KBDcraft", "CIDOO", "Leobog", "FL ESPORTS", "Gamakay", "Feker", "YUNZII"].map((n): (typeof rows)[number] => [n, K, "device"]),
  ...["CRDRAKO", "Vancer", "LunaFury", "Unius", "VortexSeries", "Fater", "Ryunix", "Zaunkoenig", "Lingbao"].map((n): (typeof rows)[number] => [n, M, "device"]),
  ...["K-snake", "Noir Gear", "UtechSmart", "Amkette"].map((n): (typeof rows)[number] => [n, MK, "device"]),
  ...["AQIRYS", "Hator", "Sades", "Cosmic Byte", "Redgear"].map((n): (typeof rows)[number] => [n, MKA, "device"]), ["Kochi", K, "device"],
  ...["Blue", "Rode", "Elgato", "TONOR", "Samson", "BOYA"].map((n): (typeof rows)[number] => [n, MIC, "device"]),
];
/** Listede olmayan ama kullanılan ekipmanda geçen marka. */
const extra: typeof rows = [["VGN", MKA, "device"], ...["Audeze", "Jabra", "Plantronics", "Creative", "FiiO", "Bose", "Sony", "ASTRO", "Bang & Olufsen", "Edifier", "iBasso", "Cayin", "Philips", "Skullcandy"].map((n): (typeof rows)[number] => [n, A, "device"]), ...["Sennheiser", "JBL", "Audio-Technica", "Shure", "FIFINE", "Beyerdynamic", "AKG"].map((n): (typeof rows)[number] => [n, AM, "device"])];

const alias: Record<string, string> = {
  "FGG Madlions": "madlions|\\bfgg\\b|\\bmad ?\\d{2}", "Logitech G": "logitech", "ASUS ROG": "asus|\\brog\\b", "Turtle Beach / ROCCAT": "turtle beach|roccat",
  Ulugames: "\\bulu ?games?\\b|\\bhowl ?75\\b|\\breload (pro|se)\\b", Smailwolf: "smail ?wolf", Blueforce: "\\bblue ?force\\b|\\bst-?mk76c\\b", FURYCUBE: "fu?ry ?cube|fruy ?cube", Rampage: "rampage|\\bsmx[ -]?r?\\d", Hawk: "\\bhawk\\b|\\bhk[ -]?\\d{3}[a-z]*\\b", "Xrades": "x[ -]?rades?\\b|\\bXR ?(68|75|98|0[17])\\b", "Quantum Gaming": "(?<!jbl )\\bquantum\\b(?! ?(\\d|one|duo|stream|tws|air))|\\bqg-", "A4Tech / Bloody": "a4 ?tech|bloody", Havit: "\\bhavit\\b|gamenote|\\bgamenote\\b|\\bgk[ -]?50\\b|\\bgk[ -]?60 ?pro\\b", "Royal Kludge": "royal ?kludge|\\brk[ -]?\\d{2}", Microsoft: "^microsoft", Lenovo: "lenovo|legion", Dell: "\\bdell\\b|alienware", Trust: "\\btrust\\b", Dark: "\\bdark\\b(?! ?(project|core|matter|knight|shark))", Inca: "\\binca\\b", Genius: "\\bgenius\\b", MSI: "\\bmsi\\b", Monster: "^monster\\b|monster ?(pusat|notebook)|\\bpusat\\b", Rode: "\\br[oø]de\\b", Blue: "\\bblue (yeti|snowball)|\\byeti\\b",
  WLMouse: "wl ?mouse|beast (x|g|mini|max)|\\bhuan ?63\\b|\\bying ?(63|75)\\b", Orbitalworks: "orbital", VXE: "\\bvxe\\b|^mad r\\b", VGN: "\\bvgn\\b|dragonfly (f1|f2|f3|y2|king)\\b|\\bv98 ?pro\\b|\\bn75 ?pro\\b", ATK: "\\batk ?(68|rs|\\b)", IPI: "\\bipi\\b",
  "7Hz": "7 ?hz\\b(?!.*khz)", Celest: "\\bcelest\\b", Pulsar: "pulsar", Cherry: "\\bcherry\\b", Tipsy: "\\btipsy\\b",
  "EDIFIER HECATE": "(edifier )?hecate", "HP / OMEN": "\\bhp\\b|\\bomen\\b", Everest: "\\beverest\\b(?! ?(max|core|60)\\b)", Mountain: "\\bmountain\\b|\\beverest ?(max|core|60)\\b|\\bmakalu\\b", Drop: "\\bdrop\\b(?! ?in)", VortexSeries: "vortex ?series|\\bignix\\b", "K-snake": "\\bk-?snake\\b", "Noir Gear": "\\bnoir\\b|^m2-?nex$", Vortex: "\\bvortex(gear)?\\b(?! ?series)",
  Creative: "sound blaster|\\bcreative\\b", Sony: "\\bsony\\b|inzone|pulse 3d", HyperX: "hyperx",
  QoA: "\\bqoa\\b", Valkyrie: "\\bvalkyrie\\b",
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[ -]/g, "[ -]?");
const make = (list: typeof rows, global: boolean): Brand[] => list.map(([name, categories, kind, vids]) => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, categories, kind, vids: vids ?? [], global,
  match: new RegExp(alias[name] ?? `\\b${esc(name)}\\b`, "i"),
}));
export const BRANDS: Brand[] = [...make(rows, false), ...make(extra, false), ...make(globals, true)];
for (const b of make(more, true)) if (!BRANDS.some((x) => x.id === b.id)) BRANDS.push(b);

/** Yazıda adı geçen marka: en önce geçen, eşitse uzun olan ("EDIFIER HECATE", "Edifier"den önce gelir). */
export function brandIn(text: string): Brand | null {
  let best: { b: Brand; at: number; len: number } | null = null;
  for (const b of BRANDS) { const m = b.match.exec(text); if (m && (!best || m.index < best.at || (m.index === best.at && m[0].length > best.len))) best = { b, at: m.index, len: m[0].length }; }
  return best?.b ?? null;
}
/** Aynı firmanın kendi numarasıyla sattığı öbür markalar: Logitech'in ASTRO'su ve Blue'su, HP'nin HyperX'i. */
const SISTER: Record<string, readonly string[]> = { "logitech-g": ["astro", "blue"], "hp-omen": ["hyperx"], corsair: ["elgato"] };
export const ATK_FAMILY: readonly string[] = ["atk", "vxe", "vgn", "velota", "fgg-madlions"];
const byId = (id: string | undefined): Brand | null => (id ? BRANDS.find((b) => b.id === id) ?? null : null);
/**
 * Takılan cihazın markası. listed: kimlik listesindeki doğrulanmış marka.
 * Numara tek markaya aitse o marka geçerlidir; "Rival 100 Dell Edition" Dell değil SteelSeries'tir.
 * Ortak numaralarda (CompX 0x3554 gibi) önce cihazın kendi söylediği ada, sonra listeye bakılır. Hiçbiri yoksa marka tahmin edilmez.
 */
export function findBrand(info: { vendorId: number; name: string; manufacturer: string }, listed?: string): Brand | null {
  const owner = BRANDS.find((b) => b.vids.includes(info.vendorId)) ?? null, said = brandIn(info.name), maker = brandIn(info.manufacturer), known = byId(listed);
  if (owner) return [said, maker].find((b) => b && SISTER[owner.id]?.includes(b.id)) ?? known ?? owner;
  if (said) return said;
  // ATK'nın ürettiği VXE ve VGN ürünlerinde "üretici" alanında ATK yazar.
  if (known && (!maker || (ATK_FAMILY.includes(known.id) && ATK_FAMILY.includes(maker.id)))) return known;
  return maker ?? known;
}

/** Uygulamanın gösterdiği dört tür. */
export type Gear = "keyboard" | "mouse" | "audio" | "mic";
export const GEAR_TEXT: Record<Gear, string> = { keyboard: tx("Klavye"), mouse: "Mouse", audio: tx("Kulaklık"), mic: tx("Mikrofon") };
