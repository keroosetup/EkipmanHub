"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/core/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  BRANDS: () => BRANDS,
  CATEGORY_TEXT: () => CATEGORY_TEXT,
  findBrand: () => findBrand,
  padOnly: () => padOnly
});
module.exports = __toCommonJS(catalog_exports);
var M = ["mouse"];
var K = ["keyboard"];
var A = ["audio"];
var G = ["gamepad"];
var X = ["accessory"];
var D = ["display"];
var P = ["mousepad"];
var MK = ["mouse", "keyboard"];
var rows = [
  ["7Hz", A, "mixed"],
  ["AbyssGaming", P, "passive"],
  ["Aeperion", P, "passive"],
  ["AFUL", A, "passive"],
  ["Angry Miao", MK, "device"],
  ["APNX", X, "mixed"],
  ["Arbiter Studio", K, "device"],
  ["ARYE", M, "device"],
  ["AsiaHorse", X, "passive"],
  ["ATK", ["mouse", "keyboard", "mousepad"], "device", [14139]],
  ["AvusGear", P, "passive"],
  ["Celest", A, "passive"],
  ["Cherry", MK, "mixed", [1130]],
  ["Chilkey", K, "device"],
  ["Darmoshark", MK, "device"],
  ["DrunkDeer", K, "device", [13613]],
  ["DUNU", A, "mixed"],
  ["Durock", X, "passive"],
  ["DYSPHORIA", P, "passive"],
  ["EarAcoustic", A, "passive"],
  ["EasySMX", G, "device"],
  ["EPOMAKER", MK, "device"],
  ["EPZ", A, "passive"],
  ["ESPTiger", P, "passive"],
  ["Fantech", ["mouse", "keyboard", "audio", "gamepad"], "device"],
  ["FGG Madlions", K, "device"],
  ["Finalmouse", MK, "device", [13853]],
  ["FLYDIGI", G, "device"],
  ["Formula V Line", X, "passive"],
  ["FreeFall", P, "passive"],
  ["Gamepower", ["mouse", "keyboard", "audio", "gamepad"], "device"],
  ["Gateron", X, "passive"],
  ["Geometric Future", X, "passive"],
  ["GEONWORKS", K, "mixed"],
  ["GHOSTGLIDES", X, "passive"],
  ["GWANG", X, "passive"],
  ["G-Wolves", M, "device", [13284]],
  ["Hitscan", M, "device"],
  ["HM Lab", X, "passive"],
  ["HMX", X, "passive"],
  ["IPI", M, "device"],
  ["Kanami", P, "passive"],
  ["KBDfans", K, "device"],
  ["KEFINE", A, "passive"],
  ["Key Kobo", X, "passive"],
  ["KEYMOJI STUDIO", X, "passive"],
  ["KeyTok", X, "passive"],
  ["Kiwi Ears", A, "mixed"],
  ["Lamzu", ["mouse", "mousepad"], "device", [14142]],
  ["LeadJoy", G, "device"],
  ["LETSHUOER", A, "mixed"],
  ["Lofree", MK, "device"],
  ["LUMINKEY", K, "device"],
  ["Maono", A, "device"],
  ["MCHOSE", MK, "device", [14391]],
  ["MelGeek", ["keyboard", "mousepad"], "device"],
  ["Melody Wings", A, "passive"],
  ["Midori", P, "passive"],
  ["Milkyway Keys", X, "passive"],
  ["MITSUKI", P, "passive"],
  ["MOJHON", G, "device"],
  ["Moondrop", A, "mixed"],
  ["NEKEY", X, "passive"],
  ["NiceHCK", A, "mixed"],
  ["Ninjutso", M, "device"],
  ["Nuphy", K, "device", [6645]],
  ["OBSBOT", D, "device"],
  ["Ocoopa", X, "passive"],
  ["ODYSSEY", P, "passive"],
  ["Orbitalworks", M, "device"],
  ["Owlab", K, "device"],
  ["Padsmith", P, "passive"],
  ["PSYCHE GEAR", P, "passive"],
  ["Pulsar", ["mouse", "keyboard", "mousepad"], "device", [14096]],
  ["Pwnage", ["mouse", "mousepad"], "device"],
  ["QoA", A, "passive"],
  ["QRD", G, "device"],
  ["Rabbido", X, "passive"],
  ["RAWM", M, "device"],
  ["Scyrox", M, "device"],
  ["SIMGOT", A, "mixed"],
  ["Sikakeyb", K, "device"],
  ["SMSL", A, "device"],
  ["Spyne", X, "passive"],
  ["Swagkey", X, "passive"],
  ["TANCHJIM", A, "mixed"],
  ["TANGZU", A, "passive"],
  ["Teevolution", M, "device"],
  ["THIEAUDIO", A, "passive"],
  ["Tipsy", A, "passive"],
  ["TNT", X, "passive"],
  ["TRYX", D, "device"],
  ["TTC", X, "passive"],
  ["Turzx", D, "device"],
  ["Uncle Panda", P, "passive"],
  ["UPERFECT", D, "device"],
  ["UR Studio", X, "passive"],
  ["Valkyrie", ["mouse", "display"], "device"],
  ["Velota", K, "device"],
  ["VXE", MK, "device"],
  ["Waizowl", M, "device"],
  ["WALLHACK", ["mouse", "keyboard", "mousepad"], "mixed"],
  ["WEIKAV", K, "device"],
  ["Wicked Cushions", X, "passive"],
  ["WLMouse", MK, "device", [13991]],
  ["WOBKEY", K, "device"],
  ["Womier", K, "device"],
  ["Wraith", ["mouse", "keyboard", "mousepad"], "device"],
  ["Wuque Studio", K, "device"],
  ["XENNS", A, "passive"],
  ["X-Raypad", P, "passive"],
  ["XVX", MK, "device"],
  ["YOLOLIV", D, "device"],
  ["Yuki Aim", P, "passive"],
  ["Yunzii", K, "device"],
  ["Zaopin", M, "device"],
  ["ZD Gaming", G, "device"],
  ["ZiiGaat", A, "passive"],
  ["Zirnex", K, "device"]
];
var globals = [
  ["Razer", ["mouse", "keyboard", "audio", "gamepad", "display"], "device", [5426]],
  ["Logitech G", ["mouse", "keyboard", "audio"], "device", [1133]],
  ["SteelSeries", ["mouse", "keyboard", "audio"], "device", [4152]],
  ["Corsair", ["mouse", "keyboard", "audio"], "device", [6940]],
  ["HyperX", ["mouse", "keyboard", "audio"], "device", [2385, 1008]],
  ["ASUS ROG", ["mouse", "keyboard", "audio", "display"], "device", [2821]],
  ["Zowie", M, "device", [6899]],
  ["Endgame Gear", ["mouse", "keyboard", "audio"], "device", [13159]],
  ["Akko", MK, "device"],
  ["Keychron", MK, "device", [13364]],
  ["Glorious", MK, "device", [12815]],
  ["Varmilo", K, "device"],
  ["Leopold", K, "device"],
  ["Turtle Beach / ROCCAT", ["mouse", "keyboard", "audio", "gamepad"], "device", [4341, 7805]]
];
var MKA = ["mouse", "keyboard", "audio"];
var more = [
  ...["Hawk", "X-Rades", "Quantum Gaming", "Rampage", "Everest", "Havit", "James Donkey", "Monster", "Dark", "Inca", "Frisby", "Snopy", "Hadron", "Marvo", "Onikuma", "Tronsmart", "T-Dagger", "Xtrike Me", "Redragon", "MSI", "Zalman", "Thermaltake", "Machenike", "Motospeed", "Dareu", "EDIFIER HECATE", "Gamdias", "Cougar", "Mars Gaming", "Krom", "Philips Evnia", "Sharkoon", "Genesis"].map((n) => [n, MKA, "device"]),
  ["A4Tech / Bloody", MKA, "device", [2522]],
  ["Rapoo", MKA, "device", [9390]],
  ["Cooler Master", MKA, "device", [9494]],
  ["Microsoft", MK, "device", [1118]],
  ["Lenovo", MKA, "device", [6127]],
  ["Dell", MKA, "device", [16700]],
  ["Trust", MKA, "device", [5215]],
  ["Genius", MKA, "device", [1112]],
  ["Wooting", K, "device", [12771]],
  ["VAXEE", M, "device", [12375]],
  ...["AULA", "Attack Shark", "AJAZZ", "Ninjutso", "Incott", "Delux", "Machenike", "Xiaomi", "Huawei", "Skyloong"].map((n) => [n, MK, "device"]),
  ...["Royal Kludge", "NuPhy", "MonsGeek", "Ducky", "Drop", "Das Keyboard", "IQUNIX", "Epomaker", "SteelSeries Apex", "Polyphony", "Meletrix", "Redmagic", "Mountain", "Vortex", "Filco", "Realforce", "HHKB", "KBDcraft", "CIDOO", "Leobog", "FL ESPORTS", "Gamakay", "Feker", "YUNZII"].map((n) => [n, K, "device"]),
  ...["Blue", "Rode", "Elgato", "TONOR", "Samson", "Trust GXT", "BOYA"].map((n) => [n, ["mic"], "device"])
];
var extra = [["VGN", MK, "device"], ...["Audeze", "Sennheiser", "Jabra", "Plantronics", "Creative", "FiiO", "JBL", "Audio-Technica", "Bose", "Sony", "Shure", "ASTRO", "FIFINE", "Bang & Olufsen", "Beyerdynamic", "Edifier", "iBasso", "Topping", "Cayin", "AKG", "Philips", "Skullcandy"].map((n) => [n, A, "device"])];
var alias = {
  "FGG Madlions": "madlions|\\bfgg\\b|\\bmad ?\\d{2}",
  "Logitech G": "logitech",
  "ASUS ROG": "asus|\\brog\\b",
  "Turtle Beach / ROCCAT": "turtle beach|roccat",
  Hawk: "\\bhawk\\b|\\bhk[ -]?\\d{3}[a-z]*\\b",
  "X-Rades": "x[ -]?rades?\\b",
  "Quantum Gaming": "\\bquantum\\b|\\bqg-",
  "A4Tech / Bloody": "a4 ?tech|bloody",
  Havit: "\\bhavit\\b|gamenote",
  "Royal Kludge": "royal ?kludge|\\brk[ -]?\\d{2}",
  Microsoft: "^microsoft",
  Lenovo: "lenovo|legion",
  Dell: "\\bdell\\b|alienware",
  Trust: "\\btrust\\b",
  Dark: "\\bdark\\b(?!moshark)",
  Inca: "\\binca\\b",
  Genius: "\\bgenius\\b",
  MSI: "\\bmsi\\b",
  Monster: "monster ?(pusat|notebook)|\\bpusat\\b",
  Rode: "\\br[o\xF8]de\\b",
  Blue: "\\bblue (yeti|snowball)|\\byeti\\b",
  WLMouse: "wl ?mouse|beast (x|g|mini|max)",
  Orbitalworks: "orbital",
  VXE: "\\bvxe\\b",
  VGN: "\\bvgn\\b",
  ATK: "\\batk ?(68|rs|\\b)",
  IPI: "\\bipi\\b",
  TNT: "\\btnt\\b",
  TTC: "\\bttc\\b",
  QRD: "\\bqrd\\b",
  "7Hz": "7 ?hz\\b(?!.*khz)",
  Celest: "\\bcelest\\b",
  Pulsar: "pulsar",
  Cherry: "\\bcherry\\b",
  Midori: "\\bmidori\\b",
  Tipsy: "\\btipsy\\b",
  Creative: "sound blaster|\\bcreative\\b",
  Sony: "\\bsony\\b|inzone|pulse 3d",
  HyperX: "hyperx",
  FreeFall: "\\bfreefall\\b",
  ODYSSEY: "\\bodyssey\\b",
  QoA: "\\bqoa\\b",
  Valkyrie: "\\bvalkyrie\\b"
};
var esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[ -]/g, "[ -]?");
var make = (list, global) => list.map(([name, categories, kind, vids]) => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  name,
  categories,
  kind,
  vids: vids ?? [],
  global,
  match: new RegExp(alias[name] ?? `\\b${esc(name)}\\b`, "i")
}));
var BRANDS = [...make(rows, false), ...make(extra, false), ...make(globals, true)];
for (const b of make(more, true)) if (!BRANDS.some((x) => x.id === b.id)) BRANDS.push(b);
function findBrand(info) {
  const text = `${info.manufacturer} ${info.name}`;
  return BRANDS.find((b) => b.match.test(text)) ?? BRANDS.find((b) => b.vids.includes(info.vendorId)) ?? null;
}
var padOnly = (b) => b.categories.every((c) => c === "mousepad");
var CATEGORY_TEXT = {
  mouse: "Mouse",
  keyboard: "Klavye",
  audio: "Ses",
  gamepad: "Kontrolc\xFC",
  accessory: "Aksesuar",
  display: "Ekran ve yay\u0131n",
  mousepad: "Mousepad",
  mic: "Mikrofon"
};
