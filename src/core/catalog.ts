import { tx } from "./dil";
import type { Category } from "./types";

export type BrandKind = "device" | "passive" | "mixed";
export interface Brand { id: string; name: string; categories: Category[]; kind: BrandKind; match: RegExp; vids: number[]; global?: boolean }

const M: Category[] = ["mouse"], K: Category[] = ["keyboard"], A: Category[] = ["audio"], G: Category[] = ["gamepad"], X: Category[] = ["accessory"], D: Category[] = ["display"], P: Category[] = ["mousepad"];
const MK: Category[] = ["mouse", "keyboard"];

/**
 * kind: "device"  = bilgisayara bağlanan, ayarı olabilen ürün
 *       "passive" = switch, keycap, ped, analog kablolu kulaklık: okunacak bir HID bağlantısı yok
 *       "mixed"   = ikisinden de var
 */
const rows: [string, Category[], BrandKind, number[]?][] = [
  ["7Hz", A, "mixed"], ["AbyssGaming", P, "passive"], ["Aeperion", P, "passive"], ["AFUL", A, "passive"],
  ["Angry Miao", MK, "device"], ["APNX", X, "mixed"], ["Arbiter Studio", K, "device"], ["ARYE", M, "device"],
  ["AsiaHorse", X, "passive"], ["ATK", ["mouse", "keyboard", "mousepad"], "device", [0x373b]], ["AvusGear", P, "passive"],
  ["Celest", A, "passive"], ["Cherry", MK, "mixed", [0x046a]], ["Chilkey", MK, "device"],
  ["Darmoshark", MK, "device"], ["DrunkDeer", K, "device", [0x352d]], ["DUNU", A, "mixed"], ["Durock", X, "passive"], ["DYSPHORIA", P, "passive"],
  ["EarAcoustic", A, "passive"], ["EasySMX", G, "device"], ["EPOMAKER", MK, "device"], ["EPZ", A, "passive"], ["ESPTiger", P, "passive"],
  ["Fantech", ["mouse", "keyboard", "audio", "gamepad"], "device"], ["FGG Madlions", K, "device"], ["Finalmouse", MK, "device", [0x361d]],
  ["FLYDIGI", G, "device"], ["Formula V Line", X, "passive"], ["FreeFall", P, "passive"],
  ["Gamepower", ["mouse", "keyboard", "audio", "gamepad"], "device"], ["Gateron", X, "passive"], ["Geometric Future", X, "passive"],
  ["GEONWORKS", K, "mixed"], ["GHOSTGLIDES", X, "passive"], ["GWANG", X, "passive"], ["G-Wolves", M, "device", [0x33e4]],
  ["Hitscan", M, "device"], ["HM Lab", X, "passive"], ["HMX", X, "passive"], ["IPI", M, "device"],
  ["Kanami", P, "passive"], ["KBDfans", K, "device"], ["KEFINE", A, "passive"], ["Key Kobo", X, "passive"], ["KEYMOJI STUDIO", X, "passive"],
  ["KeyTok", X, "passive"], ["Kiwi Ears", A, "mixed"],
  ["Lamzu", ["mouse", "mousepad"], "device", [0x373e]], ["LeadJoy", G, "device"], ["LETSHUOER", A, "mixed"], ["Lofree", MK, "device"], ["LUMINKEY", K, "device"],
  ["Maono", A, "device"], ["MCHOSE", MK, "device", [0x3837]], ["MelGeek", ["keyboard", "mousepad"], "device"], ["Melody Wings", A, "passive"], ["Midori", P, "passive"],
  ["Milkyway Keys", X, "passive"], ["MITSUKI", P, "passive"], ["MOJHON", G, "device"], ["Moondrop", A, "mixed"],
  ["NEKEY", X, "passive"], ["NiceHCK", A, "mixed"], ["Ninjutso", M, "device"], ["Nuphy", K, "device", [0x19f5]],
  ["OBSBOT", D, "device"], ["Ocoopa", X, "passive"], ["ODYSSEY", P, "passive"], ["Orbitalworks", M, "device"], ["Owlab", K, "device"],
  ["Padsmith", P, "passive"], ["PSYCHE GEAR", P, "passive"], ["Pulsar", ["mouse", "keyboard", "mousepad"], "device", [0x3710]], ["Pwnage", ["mouse", "mousepad"], "device"],
  ["QoA", A, "passive"], ["QRD", G, "device"], ["Rabbido", X, "passive"], ["RAWM", M, "device"],
  ["Scyrox", M, "device"], ["SIMGOT", A, "mixed"], ["Sikakeyb", K, "device"], ["SMSL", A, "device"], ["Spyne", X, "passive"], ["Swagkey", X, "passive"],
  ["TANCHJIM", A, "mixed"], ["TANGZU", A, "passive"], ["Teevolution", M, "device"], ["THIEAUDIO", A, "passive"], ["Tipsy", A, "passive"],
  ["TNT", X, "passive"], ["TRYX", D, "device"], ["TTC", X, "passive"], ["Turzx", D, "device"],
  ["Uncle Panda", P, "passive"], ["UPERFECT", D, "device"], ["UR Studio", X, "passive"],
  ["Valkyrie", ["mouse", "display"], "device"], ["Velota", K, "device"], ["VXE", MK, "device"],
  ["Waizowl", M, "device"], ["WALLHACK", ["mouse", "keyboard", "mousepad"], "mixed"], ["WEIKAV", K, "device"], ["Wicked Cushions", X, "passive"],
  ["WLMouse", MK, "device", [0x36a7]], ["WOBKEY", K, "device"], ["Womier", K, "device"], ["Wraith", ["mouse", "keyboard", "mousepad"], "device"], ["Wuque Studio", K, "device"],
  ["XENNS", A, "passive"], ["X-Raypad", P, "passive"], ["XVX", MK, "device"], ["YOLOLIV", D, "device"], ["Yuki Aim", P, "passive"], ["Yunzii", K, "device"],
  ["Zaopin", M, "device"], ["ZD Gaming", G, "device"], ["ZiiGaat", A, "passive"], ["Zirnex", K, "device"],
];
const globals: typeof rows = [
  ["Razer", ["mouse", "keyboard", "audio", "gamepad", "display"], "device", [0x1532]], ["Logitech G", ["mouse", "keyboard", "audio"], "device", [0x046d]],
  ["SteelSeries", ["mouse", "keyboard", "audio"], "device", [0x1038]], ["Corsair", ["mouse", "keyboard", "audio"], "device", [0x1b1c]],
  ["HyperX", ["mouse", "keyboard", "audio"], "device", [0x0951, 0x03f0]], ["ASUS ROG", ["mouse", "keyboard", "audio", "display"], "device", [0x0b05]],
  ["Zowie", M, "device", [0x1af3]], ["Endgame Gear", ["mouse", "keyboard", "audio"], "device", [0x3367]], ["Akko", MK, "device"],
  ["Keychron", MK, "device", [0x3434]], ["Glorious", MK, "device", [0x320f]], ["Varmilo", K, "device"], ["Leopold", K, "device"],
  ["Turtle Beach / ROCCAT", ["mouse", "keyboard", "audio", "gamepad"], "device", [0x10f5, 0x1e7d]],
];
/** Türkiye'de ve dünyada yaygın diğer markalar. Numara yalnızca markaya özel olduğu bilinenlerde var; diğerleri USB'deki adından tanınır. */
const MKA: Category[] = ["mouse", "keyboard", "audio"];
const more: typeof rows = [
  ...["Hawk", "Xrades", "Quantum Gaming", "Rampage", "FURYCUBE", "Ulugames", "Smailwolf", "Blueforce", "Everest", "Havit", "James Donkey", "Monster", "Dark", "Inca", "Frisby", "Snopy", "Hadron", "Marvo", "Onikuma", "Tronsmart", "T-Dagger", "Xtrike Me", "Redragon", "MSI", "Zalman", "Thermaltake", "Machenike", "Motospeed", "Dareu", "EDIFIER HECATE", "Gamdias", "Cougar", "Mars Gaming", "Krom", "Philips Evnia", "Sharkoon", "Genesis"].map((n): (typeof rows)[number] => [n, MKA, "device"]),
  ["A4Tech / Bloody", MKA, "device", [0x09da]], ["Rapoo", MKA, "device", [0x24ae]], ["Cooler Master", MKA, "device", [0x2516]], ["Microsoft", MK, "device", [0x045e]], ["Lenovo", MKA, "device", [0x17ef]], ["Dell", MKA, "device", [0x413c]], ["Trust", MKA, "device", [0x145f]], ["Genius", MKA, "device", [0x0458]],
  ["Wooting", K, "device", [0x31e3]], ["VAXEE", M, "device", [0x3057]],
  ...["AULA", "Attack Shark", "AJAZZ", "Ninjutso", "Incott", "Delux", "Machenike", "Xiaomi", "Huawei", "Skyloong", "CoolKiller", "Keydous", "Durgod", "Thunderobot", "Newmen", "Xinmeng", "8BitDo", "GravaStar", "Royalaxe", "NIZ"].map((n): (typeof rows)[number] => [n, MK, "device"]),
  ...["Royal Kludge", "NuPhy", "MonsGeek", "Ducky", "Drop", "Das Keyboard", "IQUNIX", "Epomaker", "SteelSeries Apex", "Polyphony", "Meletrix", "Redmagic", "Mountain", "Vortex", "Filco", "Realforce", "HHKB", "KBDcraft", "CIDOO", "Leobog", "FL ESPORTS", "Gamakay", "Feker", "YUNZII"].map((n): (typeof rows)[number] => [n, K, "device"]),
  ...["Blue", "Rode", "Elgato", "TONOR", "Samson", "Trust GXT", "BOYA"].map((n): (typeof rows)[number] => [n, ["mic"], "device"]),
];
/** Listede olmayan ama kullanılan ekipmanda geçen marka. */
const extra: typeof rows = [["VGN", MK, "device"], ...["Audeze", "Sennheiser", "Jabra", "Plantronics", "Creative", "FiiO", "JBL", "Audio-Technica", "Bose", "Sony", "Shure", "ASTRO", "FIFINE", "Bang & Olufsen", "Beyerdynamic", "Edifier", "iBasso", "Topping", "Cayin", "AKG", "Philips", "Skullcandy"].map((n): (typeof rows)[number] => [n, A, "device"])];

const alias: Record<string, string> = {
  "FGG Madlions": "madlions|\\bfgg\\b|\\bmad ?\\d{2}", "Logitech G": "logitech", "ASUS ROG": "asus|\\brog\\b", "Turtle Beach / ROCCAT": "turtle beach|roccat",
  Ulugames: "\\bulu ?games?\\b|\\bhowl ?75\\b|\\breload (pro|se)\\b", Smailwolf: "smail ?wolf", Blueforce: "\\bblue ?force\\b|\\bst-?mk76c\\b", FURYCUBE: "fu?ry ?cube|fruy ?cube", Rampage: "rampage|\\bsmx[ -]?r?\\d", Hawk: "\\bhawk\\b|\\bhk[ -]?\\d{3}[a-z]*\\b", "Xrades": "x[ -]?rades?\\b|\\bXR ?(68|75|98|0[17])\\b", "Quantum Gaming": "\\bquantum\\b|\\bqg-", "A4Tech / Bloody": "a4 ?tech|bloody", Havit: "\\bhavit\\b|gamenote|\\bgamenote\\b|\\bgk[ -]?50\\b|\\bgk[ -]?60 ?pro\\b", "Royal Kludge": "royal ?kludge|\\brk[ -]?\\d{2}", Microsoft: "^microsoft", Lenovo: "lenovo|legion", Dell: "\\bdell\\b|alienware", Trust: "\\btrust\\b", Dark: "\\bdark\\b(?!moshark)", Inca: "\\binca\\b", Genius: "\\bgenius\\b", MSI: "\\bmsi\\b", Monster: "monster ?(pusat|notebook)|\\bpusat\\b", Rode: "\\br[oø]de\\b", Blue: "\\bblue (yeti|snowball)|\\byeti\\b",
  WLMouse: "wl ?mouse|beast (x|g|mini|max)", Orbitalworks: "orbital", VXE: "\\bvxe\\b", VGN: "\\bvgn\\b|dragonfly (f1|f2|f3|y2|king)\\b|\\bv98 ?pro\\b|\\bn75 ?pro\\b", ATK: "\\batk ?(68|rs|\\b)", IPI: "\\bipi\\b", TNT: "\\btnt\\b",
  TTC: "\\bttc\\b", QRD: "\\bqrd\\b", "7Hz": "7 ?hz\\b(?!.*khz)", Celest: "\\bcelest\\b", Pulsar: "pulsar", Cherry: "\\bcherry\\b", Midori: "\\bmidori\\b", Tipsy: "\\btipsy\\b",
  Creative: "sound blaster|\\bcreative\\b", Sony: "\\bsony\\b|inzone|pulse 3d", HyperX: "hyperx",
  FreeFall: "\\bfreefall\\b", ODYSSEY: "\\bodyssey\\b", QoA: "\\bqoa\\b", Valkyrie: "\\bvalkyrie\\b",
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[ -]/g, "[ -]?");
const make = (list: typeof rows, global: boolean): Brand[] => list.map(([name, categories, kind, vids]) => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, categories, kind, vids: vids ?? [], global,
  match: new RegExp(alias[name] ?? `\\b${esc(name)}\\b`, "i"),
}));
export const BRANDS: Brand[] = [...make(rows, false), ...make(extra, false), ...make(globals, true)];
for (const b of make(more, true)) if (!BRANDS.some((x) => x.id === b.id)) BRANDS.push(b);

/**
 * Ortak üretici numaraları (CompX 0x3554 gibi) birden çok markada kullanıldığı için
 * katalogda tek markaya bağlanmaz; önce ürün adına, sonra markaya özel numaraya bakılır.
 */
export function findBrand(info: { vendorId: number; name: string; manufacturer: string }, listed?: string): Brand | null {
  const text = `${info.manufacturer} ${info.name}`;
  return BRANDS.find((b) => b.match.test(text)) ?? (listed ? BRANDS.find((b) => b.id === listed) : undefined) ?? BRANDS.find((b) => b.vids.includes(info.vendorId)) ?? null;
}

/** Yalnızca mousepad üreten markalar cihaz listesinden ayrı tutulur. */
export const padOnly = (b: Brand): boolean => b.categories.every((c) => c === "mousepad");

export const CATEGORY_TEXT: Record<Category, string> = {
  mouse: "Mouse", keyboard: tx("Klavye"), audio: tx("Ses"), gamepad: tx("Kontrolcü"), accessory: tx("Aksesuar"), display: tx("Ekran ve yayın"), mousepad: "Mousepad", mic: tx("Mikrofon"),
};
