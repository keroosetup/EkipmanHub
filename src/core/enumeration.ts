import { ATK_FAMILY, brandIn, findBrand } from "./catalog";
import { candidateNames, candidates, CHIP, otherProduct, vague } from "./identity";
import { printOf, verified } from "./print";
import USB from "./ids.json";
import { madName } from "./madlions";
import KINDS from "./kinds.json";
import VIA from "./via.json";
import { headsetName, headsetVendor } from "./headsets";
import { tx } from "./dil";
import type { Category, Peripheral, RawHid, TransportKind } from "./types";

/**
 * Attack Shark R1, X3, X6, X11 ve kardeşleri aynı numaraları paylaşır, kendini yalnızca "2.4G Wireless Device" diye tanıtır.
 * Kaynak: davifontesm/attack-shark-r1-linux, OpenMouse. Birkaç Delux ve VortexSeries mouse'u da aynı alıcıyı kullanır; model bu yüzden yazılmaz.
 */
const SHARK = Object.fromEntries(["fa55", "fa60", "fa61"].map((p) => [`1d57:${p}`, ["", "m"]]));
export const sharedId = (d: { vendorId?: number; productId?: number }): boolean => d.vendorId === 0x1d57 && [0xfa55, 0xfa60, 0xfa61].includes(d.productId ?? 0);
const IDS = { ...VIA, ...USB, ...SHARK } as unknown as Record<string, [string, string, string?]>;
/** Sürücü kitaplığında mouse diye geçen ASUS klavyeleri: Azoth, Azoth Extreme, Strix Scope II 96, Falchion RX. */
for (const p of ["1a85", "1b42", "1cf1", "1ab0", "1b7a", "1b06"]) { const x = IDS[`0b05:${p}`]; if (x) IDS[`0b05:${p}`] = [x[0], "k", x[2]]; }
/** Hem mouse hem klavye ile satılan ortak alıcılar (Logitech LIGHTSPEED, Bolt, Unifying; Corsair SLIPSTREAM): türü numaradan bilinemez. */
const BOTH = new Set([...["c52b", "c532", "c539", "c53a", "c53d", "c53f", "c541", "c543", "c545", "c547", "c548", "c54d"].map((p) => `046d:${p}`), "1b1c:1bdc", "1b1c:2b00"]);
/** Sürücüsü olan ama marka listesinde adı geçmeyen kimliklerin türü. */
const KIND = new Map([...KINDS.m.map((k) => [k, "m"] as const), ...KINDS.k.map((k) => [k, "k"] as const)]);
/** Türü numarasından kesin bilinen cihaz. */
export const typed = (d: { vendorId: number; productId: number }): boolean => { const k = `${hex(d.vendorId)}:${hex(d.productId)}`; return !BOTH.has(k) && (!!IDS[k]?.[1] || KIND.has(k)); };
const hex = (n: number) => n.toString(16).padStart(4, "0");

/** Adını genel bildiren ama kimliği bilinen cihazlar (kaynak: Oztturk/WraithLinux). */
const KNOWN: Record<string, string> = { "093a:522c": "Wraith W1" };
/** Wraith klavyelerinin birden çok boyu (W60, W65, W75…) bu numarayı paylaşır: model yalnızca cihaz kendisi söylerse yazılır. */
const wraithKeyboard = (product: string): string => { const n = /\bW[ -]?(\d{2,3})(?!\d)/i.exec(product)?.[1]; return n ? `Wraith W${n}` : tx("Wraith klavye"); };

/** Windows'un sanal aygıtları, dokunmatik yüzey ve dokunmatik ekran: mouse veya klavye gibi görünürler ama değildirler. */
const NOT_GEAR = /\bvirtual\b|hidmini|\bvhid|hidi2c|i2c[ -]?hid|touch ?(pad|screen|panel)|track ?pad|digitizer|dokunmatik|\bstylus\b/i;
export const notGearName = (name: string): boolean => NOT_GEAR.test(name);
/** USB ve Bluetooth cihazların Windows yolunda üretici numarası (vid) yazar; bilgisayarın içindekilerde ve sanal olanlarda yazmaz. */
const inside = (d: RawHid): boolean => /^\\\\[?.]\\hid#/i.test(d.path ?? "") && !/vid[_&]/i.test(d.path!);
/** Logitech G HUB ve eski Gaming Software'in eklediği sanal mouse ve klavye: numarası Logitech'tir ama ortada cihaz yoktur (28.12.2026). */
const GHOST = new Set(["046d:c231", "046d:c232"]);
export const ghostKey = (key: string): boolean => { const [v, p] = key.split(":").map(Number); return GHOST.has(`${hex(v || 0)}:${hex(p || 0)}`); };
/** Windows cihaz yolundaki ilk sayı ağaçtaki derinliktir. USB'ye takılı bir cihaz hep daha derindedir; 1 ve 2, programın yarattığı sanal cihazdır. */
const software = (d: RawHid): boolean => /^\\\\[?.]\\hid#[^#]*vid[_&][^#]*#[12]&/i.test(d.path ?? "");
const touch = (list: RawHid[]): boolean => list.some((d) => d.usagePage === 0x0d && (d.usage === 4 || d.usage === 5)) && !list.some((d) => d.usagePage === 1 && d.usage === 6);
const notGear = (list: RawHid[]): boolean => list.every(inside) || list.every(software) || GHOST.has(`${hex(list[0]!.vendorId)}:${hex(list[0]!.productId)}`) || touch(list) || list.some((d) => notGearName(`${d.manufacturer ?? ""} ${d.product ?? ""}`));
/** Dizüstü: dokunmatik yüzeyi bilgisayarın içine (I2C) bağlıdır. */
export const isLaptop = (raw: readonly RawHid[]): boolean => raw.some((d) => /hidi2c|i2c[ -]?hid/i.test(d.product ?? "") || (inside(d) && d.usagePage === 0x0d && d.usage === 5));

export function detectTransport(paths: string[], name: string): TransportKind {
  const path = paths.join(" ").toLowerCase();
  // Windows Bluetooth HID hizmet kimlikleri: klasik {00001124-…}, LE {00001812-…}
  if (/\{0000(1124|1812)-/.test(path)) return "bluetooth";
  if (/dongle|receiver|2\.4 ?g|wireless|lightspeed|nearlink/i.test(name)) return "dongle-24ghz";
  // USB olduğu kesin ama ad "alıcı mı, cihazın kendisi mi" söylemiyorsa tahmin etmeyiz.
  return "usb";
}

export function detectCategory(name: string, list: RawHid[], brandCategories: Category[] | undefined, listed?: string): Category {
  name = name.replace(/wl ?mouse/gi, "WL"); // marka adındaki "mouse", klavyesini mouse yapmasın
  if (/\bhuan ?63\b|\bying ?(63|75)\b/i.test(name)) return "keyboard";
  if (/\bevo ?x\b/i.test(name)) return "accessory"; // ses kartı
  // Anakart/kasa ışık denetleyicileri "controller" adını taşır ama oyun kolu değildir.
  if (/\b(led|rgb|argb|aura|lighting|fan|usb audio) ?(led|light|device|controller|control|hub)/i.test(name)) return "accessory";
  // W1 mouse'u klavye arayüzü de bildirir ama mouse'tur; W60, W65, W75 ve W100 klavyedir.
  if (/wraith/i.test(name) && /\bw ?1\b/i.test(name)) return "mouse";
  if (/^wraith (klavye|keyboard)/i.test(name) || /wraith/i.test(name) && /\bw ?(60|65|75|100)\b/i.test(name)) return "keyboard";
  if (list[0]?.vendorId === 0x093a) return "mouse"; // PixArt yalnızca mouse alıcısı ve sensörü üretir
  if (listed === "m" && !/keyboard|klavye/i.test(name)) return "mouse"; if (listed === "k" && !/mouse/i.test(name)) return "keyboard";
  if (/keyboard|klavye|\b(6[0-9]|75|80|87) ?(he|rx)\b/i.test(name)) return "keyboard";
  if (/mouse|dragonfly|viper|superlight/i.test(name)) return "mouse";
  if (/headset|headphone|kulakl|dac\b|audio|microphone|earphone/i.test(name)) return "audio";
  if (/gamepad|controller|joystick/i.test(name)) return "gamepad";
  const has = (page: number, usage?: number) => list.some((d) => d.usagePage === page && (usage === undefined || d.usage === usage));
  if (has(1, 5) || has(1, 4)) return "gamepad";
  if (has(0xff60, 0x61)) return "keyboard";
  const first = [...list].filter((d) => d.usagePage === 1 && (d.usage === 2 || d.usage === 6)).sort((a, b) => (a.interface ?? 0) - (b.interface ?? 0))[0];
  if (first) return first.usage === 2 ? "mouse" : "keyboard";
  if (brandCategories?.length === 1) return brandCategories[0]!;
  return "accessory";
}

/** Aynı fiziksel cihazın birden çok HID arayüzünü tek kayıtta toplar. */
export function groupDevices(raw: RawHid[]): Peripheral[] {
  const groups = new Map<string, RawHid[]>();
  for (const d of raw) {
    if (!d || typeof d.vendorId !== "number" || typeof d.productId !== "number" || d.vendorId === 0) continue;
    const key = `${hex(d.vendorId)}:${hex(d.productId)}:${(d.serialNumber ?? "").trim()}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(d);
  }
  // Aynı cihazın bir arayüzü seri numarasını söylemeyebilir: ayrı bir klavye veya mouse sanılmasın.
  for (const [key, list] of [...groups]) if (key.endsWith(":")) { const twin = [...groups.keys()].filter((k) => k !== key && k.startsWith(key)); if (twin.length === 1) { groups.get(twin[0]!)!.push(...list); groups.delete(key); } }
  return [...groups].map(([id, list]) => {
    const { vendorId, productId } = list[0]!;
    const manufacturer = list.find((d) => d.manufacturer?.trim())?.manufacturer?.trim() ?? "";
    const product = list.find((d) => d.product?.trim())?.product?.trim() ?? "";
    const at = `${hex(vendorId)}:${hex(productId)}`, said = brandIn(product);
    const table = vendorId === 0x2e3c && productId === 0xc365 ? wraithKeyboard(product) : KNOWN[at] ?? madName(vendorId, productId);
    // Aynı numarayı başka markalar da kullanabilir (093a:522c Incott'ta da var): cihaz kendi markasını söylüyorsa ona inanılır.
    const known = table && (!said || said.id === brandIn(table)?.id) ? table : undefined;
    const headset = headsetName(vendorId, productId), entry = known || table ? undefined : IDS[at], other = otherProduct(vendorId, product, entry), listed = other ? undefined : entry;
    const brand = findBrand({ vendorId, name: known ?? headset ?? product, manufacturer }, listed?.[0]), short = brand?.name.split(" / ")[0];
    // Cihaz yalnızca "2.4G Receiver" ya da "VXE Mouse Dongle" diyorsa model, doğrulanmış listeden yazılır.
    const model = listed?.[2] && brand?.id === listed[0] && (vague(product) || vendorId === 0x36a7) ? (brand.match.test(listed[2]) ? listed[2] : `${short} ${listed[2]}`) : undefined;
    const plain = known ?? headset ?? model ?? (product && !(vague(product) && brand && !said) ? product : null);
    const full = `${manufacturer} ${known ?? ""} ${product}`, both = BOTH.has(at), type = both ? "m" : madName(vendorId, productId) ? "k" : entry?.[1] || KIND.get(at), has = (u: number) => list.some((d) => d.usagePage === 1 && d.usage === u);
    const out = !headset && notGear(list), category = headset ? "audio" : out ? "accessory" : detectCategory(full, list, brand?.categories, type);
    // İki sırayı da dene: sonuç değişiyorsa tür kesin değildir.
    const unsure = !out && (both || !headset && has(2) && has(6) && detectCategory(full, list.map((d) => (d.usagePage === 1 && (d.usage === 2 || d.usage === 6) ? { ...d, usage: 8 - d.usage } : d)), brand?.categories, type) !== category);
    const maybe = brand && (known || headset || said || listed?.[0] || !ATK_FAMILY.includes(brand.id)) ? null : candidates(vendorId, productId, category), noun = category === "mouse" ? "mouse" : category === "keyboard" ? tx("klavye") : tx("cihaz");
    const name = maybe && (!plain || vague(plain)) ? `${candidateNames(maybe)} ${noun}` : plain ?? (brand ? `${short} ${noun}` : product || tx("Bilinmeyen cihaz {0}", at));
    const print = printOf(list, product), sure = out || headset ? null : verified(at, print);
    // Çip üreticisinin numarası ve genel bir ad: model listeden geliyor, cihaz doğrulamadı.
    const doubt = !sure && !out && !headset && !known && (category === "mouse" || category === "keyboard") && (!!maybe || (CHIP.has(vendorId) && !!brand && !said && vague(product)));
    if (sure) return { id, vendorId, productId, manufacturer, name: sure.name, serial: (list[0]!.serialNumber ?? "").trim(), category: sure.category, print, selfNamed: true, ...(listed?.[0] && listed[0] !== sure.brandId ? { other: true } : {}),
      transport: detectTransport(list.map((d) => d.path ?? ""), product), brandId: sure.brandId, interfaces: list.map((d) => ({ usagePage: d.usagePage ?? 0, usage: d.usage ?? 0, interface: d.interface ?? -1 })) };
    return {
      print, ...(doubt ? { doubt } : {}), ...(maybe ? { maybe } : {}), ...(other ? { other } : {}), ...(said && brand?.id === said.id ? { selfNamed: true } : {}),
      id, vendorId, productId, manufacturer, name, serial: (list[0]!.serialNumber ?? "").trim(),
      category, ...(unsure ? { unsure } : {}),
      transport: detectTransport(list.map((d) => d.path ?? ""), product), brandId: maybe ? null : brand?.id ?? null,
      interfaces: list.map((d) => ({ usagePage: d.usagePage ?? 0, usage: d.usage ?? 0, interface: d.interface ?? -1 })),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

const NOT_HEADSET = /ses kart|\bevo ?x\b|sound ?(card|blaster)|\bdac\b|\bamp\b|interface|mixer|scarlett|audient|\bevo ?(4|8|16)\b|\bvolt\b|goxlr|wave ?(xlr|3)|\bmic\b|microphone|mikrofon|speaker bar|monit|display/i;
/** Dinleme çıkışı olan masa mikrofonları: Windows'ta hoparlör gibi de görünürler ama kulaklık değildirler. */
const DESK_MIC = /\bgk[ -]?(50|60)( ?pro)?\b|quadcast|solocast|duocast|\byeti\b|snowball|seiren|\bnt-?usb|\bat2020|\bmv7|\bmv88|ampligame ?a\d/i;
/** Alıcısı markasını söylemeyen kulaklıklar: Windows'taki tam ad → model. Rampage BLITZ gerçek cihazda görüldü (27.12.2026). */
const DONGLE_NAMES: Record<string, string> = { blitz: "Rampage BLITZ" };
export const JACK_ID = "audio:jack";
/** Windows'ta Chromium USB ses aygıtlarının adına "(046d:0a66)" biçiminde kimlik ekler. */
export function audioDevices(list: { kind: string; label: string; deviceId: string }[]): Peripheral[] {
  const seen = new Map<string, Peripheral>();
  for (const d of list) {
    if (d.kind !== "audiooutput" || !d.label || d.deviceId === "default" || d.deviceId === "communications") continue;
    const ids = /\(([0-9a-f]{4}):([0-9a-f]{4})\)\s*$/i.exec(d.label);
    if (!ids) continue;
    const label = d.label.replace(ids[0], "").trim();
    const vendorId = parseInt(ids[1]!, 16), productId = parseInt(ids[2]!, 16), raw = (/\((.+)\)\s*$/.exec(label)?.[1] ?? label).replace(/^\d+- ?/, "").replace(/\s+(chat|game)$/i, "");
    const dongle = DONGLE_NAMES[raw.trim().toLowerCase()], known = headsetName(vendorId, productId) ?? dongle;
    // Ses kartı, DAC, mikrofon ve arayüzler kulaklık değildir.
    if (/\bevo ?x\b/i.test(d.label) || (!known && (NOT_HEADSET.test(raw) || DESK_MIC.test(raw)))) continue;
    const maker = headsetVendor(vendorId), name = known ?? (maker && !raw.toLowerCase().includes(maker.toLowerCase()) ? `${maker} ${raw}` : raw);
    const id = `audio:${ids[1]}:${ids[2]}`.toLowerCase();
    seen.set(id, { id, vendorId, productId, name, manufacturer: "", serial: "", category: "audio", transport: dongle ? "dongle-24ghz" : "usb", audioMatch: raw,
      brandId: findBrand({ vendorId, name, manufacturer: "" })?.id ?? null, interfaces: [] });
  }
  // 3,5 mm girişe takılan kulaklık kendini tanıtmaz; tek bir kartta gösterilir, modeli kullanıcı seçer.
  const jack = list.filter((d) => d.kind === "audiooutput" && d.deviceId !== "default" && d.deviceId !== "communications" && !/\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i.test(d.label) && /realtek|high definition|hoparl|speaker|kulakl|headphone/i.test(d.label) && !/hdmi|displayport|nvidia|amd|intel.*(display|ekran)|virtual|cable|steam|voicemeeter|monit/i.test(d.label));
  if (jack.length)
    seen.set(JACK_ID, { id: JACK_ID, vendorId: 0, productId: 1, name: tx("3,5 mm kulaklık"), manufacturer: "", serial: "", category: "audio", transport: "usb", brandId: null, interfaces: [],
      ...(jack.some((d) => /kulakl|headphone|headset/i.test(d.label) && !/hoparl|speaker/i.test(d.label)) ? {} : { loose: true }) });
  return [...seen.values()];
}

const NOT_MIC = /virtual|cable|voicemeeter|steam streaming|stereo ?mix|stereo kar|\bevo ?x\b|loopback|wave link|broadcast|webcam|camera|kamera|droidcam|\bobs\b/i;
/** Kendi kartı olacak mikrofonlar. Kulaklığın üstündeki mikrofon ayrı kart olmaz, kulaklığın sayfasında ayarlanır. */
export function micDevices(list: { kind: string; label: string; deviceId: string }[], headsets: readonly Peripheral[]): Peripheral[] {
  const seen = new Map<string, Peripheral>();
  for (const d of list) {
    if (d.kind !== "audioinput" || !d.label || d.deviceId === "default" || d.deviceId === "communications" || NOT_MIC.test(d.label)) continue;
    const ids = /\(([0-9a-f]{4}):([0-9a-f]{4})\)\s*$/i.exec(d.label), label = ids ? d.label.replace(ids[0], "").trim() : d.label.trim();
    const vendorId = ids ? parseInt(ids[1]!, 16) : 0, productId = ids ? parseInt(ids[2]!, 16) : 2;
    if (ids ? headsets.some((h) => h.vendorId === vendorId && h.productId === productId) : headsets.some((h) => h.id === JACK_ID)) continue;
    const raw = (/\((.+)\)\s*$/.exec(label)?.[1] ?? label).replace(/^\d+- ?/, ""), brand = findBrand({ vendorId, name: raw, manufacturer: "" });
    const id = `mic:${ids ? `${ids[1]}:${ids[2]}`.toLowerCase() : "jack"}`;
    if (!seen.has(id)) seen.set(id, { id, vendorId, productId, name: ids ? raw : tx("Bilgisayarın mikrofonu"), manufacturer: "", serial: "", category: "mic", transport: "usb", audioMatch: label, brandId: ids ? brand?.id ?? null : null, interfaces: [], ...(ids || /kulakl|headset/i.test(d.label) ? {} : { loose: true }) });
  }
  return [...seen.values()];
}
