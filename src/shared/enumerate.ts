import { brandIn, findBrand, inAtkFamily, shortBrand } from "./brands";
import KINDS from "./data/kinds.json";
import USB from "./data/ids.json";
import VIA from "./data/via.json";
import { headsetName } from "./headsets";
import { usbKey, type UsbId } from "./hex";
import { tx } from "./i18n";
import { candidateNames, candidates, chipVendor, otherProduct, vague, type Listed } from "./identify";
import { madName } from "./madlions";
import { printOf, verified } from "./prints";
import type { Category, Device, HidPart, RawHid, Transport } from "./types";

/**
 * Attack Shark R1, X3, X6, X11 ve kardeşleri aynı numaraları paylaşır, kendini yalnızca "2.4G Wireless Device" diye tanıtır.
 * Kaynak: davifontesm/attack-shark-r1-linux, OpenMouse. Birkaç Delux ve VortexSeries mouse'u da aynı alıcıyı kullanır; model bu yüzden yazılmaz.
 */
const SHARK_RECEIVERS = new Set(["1d57:fa55", "1d57:fa60", "1d57:fa61"]);
export const sharkReceiver = (d: UsbId): boolean => SHARK_RECEIVERS.has(usbKey(d));
/** Sürücü kitaplığında mouse diye geçen ASUS klavyeleri: Azoth, Azoth Extreme, Strix Scope II 96, Falchion RX. */
const ASUS_KEYBOARDS = new Set(["1a85", "1b42", "1cf1", "1ab0", "1b7a", "1b06"].map((p) => `0b05:${p}`));
const LISTED: ReadonlyMap<string, Listed> = (() => {
  const all = new Map<string, Listed>();
  for (const table of [VIA, USB] as unknown as Record<string, Listed>[]) for (const [key, row] of Object.entries(table)) all.set(key, row);
  for (const key of SHARK_RECEIVERS) all.set(key, ["", "m"]);
  for (const key of ASUS_KEYBOARDS) {
    const row = all.get(key);
    if (row) all.set(key, row[2] === undefined ? [row[0], "k"] : [row[0], "k", row[2]]);
  }
  return all;
})();
/** Doğrulanmış kimlik listesi (denetim için). */
export const listedIds = (): readonly (readonly [string, Listed])[] => [...LISTED];
/** Hem mouse hem klavye ile satılan ortak alıcılar (Logitech LIGHTSPEED, Bolt, Unifying; Corsair SLIPSTREAM): türü numaradan bilinemez. */
const BOTH = new Set([
  ...["c52b", "c532", "c539", "c53a", "c53d", "c53f", "c541", "c543", "c545", "c547", "c548", "c54d"].map((p) => `046d:${p}`),
  "1b1c:1bdc",
  "1b1c:2b00",
]);
/** Sürücüsü olan ama marka listesinde adı geçmeyen kimliklerin türü. */
const KIND = new Map<string, string>([...KINDS.m.map((k) => [k, "m"] as const), ...KINDS.k.map((k) => [k, "k"] as const)]);
/** Türü numarasından kesin bilinen cihaz. */
export function typed(d: UsbId): boolean {
  const key = usbKey(d);
  return !BOTH.has(key) && (!!LISTED.get(key)?.[1] || KIND.has(key));
}

/** Adını genel bildiren ama kimliği bilinen cihazlar (kaynak: Oztturk/WraithLinux). */
const KNOWN: Record<string, string> = { "093a:522c": "Wraith W1" };
/** Wraith klavyelerinin birden çok boyu (W60, W65, W75…) bu numarayı paylaşır: model yalnızca cihaz kendisi söylerse yazılır. */
function wraithKeyboard(product: string): string {
  const size = /\bW[ -]?(\d{2,3})(?!\d)/i.exec(product)?.[1];
  return size ? `Wraith W${size}` : tx("Wraith klavye");
}

/** Windows'un sanal aygıtları, dokunmatik yüzey ve dokunmatik ekran: mouse veya klavye gibi görünürler ama değildirler. */
const NOT_GEAR = /\bvirtual\b|hidmini|\bvhid|hidi2c|i2c[ -]?hid|touch ?(pad|screen|panel)|track ?pad|digitizer|dokunmatik|\bstylus\b/i;
export const notGearName = (name: string): boolean => NOT_GEAR.test(name);
const at = (parts: readonly RawHid[], page: number, usage: number): boolean => parts.some((d) => d.usagePage === page && d.usage === usage);
/** USB ve Bluetooth cihazların Windows yolunda üretici numarası (vid) yazar; bilgisayarın içindekilerde ve sanal olanlarda yazmaz. */
const builtIn = (d: RawHid): boolean => /^\\\\[?.]\\hid#/i.test(d.path ?? "") && !/vid[_&]/i.test(d.path ?? "");
/** Logitech G HUB ve eski Gaming Software'in eklediği sanal mouse ve klavye: numarası Logitech'tir ama ortada cihaz yoktur. */
const GHOSTS = new Set(["046d:c231", "046d:c232"]);
/** Onluk kayıt anahtarı ("1133:49713") sanal bir Logitech aygıtına mı ait? */
export function ghostKey(pair: string): boolean {
  const [vendorId, productId] = pair.split(":").map(Number);
  return GHOSTS.has(usbKey({ vendorId: vendorId || 0, productId: productId || 0 }));
}
/** Windows cihaz yolundaki ilk sayı ağaçtaki derinliktir. USB'ye takılı bir cihaz hep daha derindedir; 1 ve 2, programın yarattığı sanal cihazdır. */
const madeBySoftware = (d: RawHid): boolean => /^\\\\[?.]\\hid#[^#]*vid[_&][^#]*#[12]&/i.test(d.path ?? "");
const touchSurface = (parts: readonly RawHid[]): boolean => (at(parts, 0x0d, 4) || at(parts, 0x0d, 5)) && !at(parts, 1, 6);
function notGear(key: string, parts: readonly RawHid[]): boolean {
  return parts.every(builtIn) || parts.every(madeBySoftware) || GHOSTS.has(key) || touchSurface(parts) || parts.some((d) => notGearName(`${d.manufacturer ?? ""} ${d.product ?? ""}`));
}
/** Dizüstü: dokunmatik yüzeyi bilgisayarın içine (I2C) bağlıdır. */
export const isLaptop = (raw: readonly RawHid[]): boolean => raw.some((d) => /hidi2c|i2c[ -]?hid/i.test(d.product ?? "") || (builtIn(d) && d.usagePage === 0x0d && d.usage === 5));

export function detectTransport(paths: readonly string[], name: string): Transport {
  // Windows Bluetooth HID hizmet kimlikleri: klasik {00001124-…}, LE {00001812-…}
  if (/\{0000(1124|1812)-/.test(paths.join(" ").toLowerCase())) return "bluetooth";
  if (/dongle|receiver|2\.4 ?g|wireless|lightspeed|nearlink/i.test(name)) return "dongle-24ghz";
  // USB olduğu kesin ama ad "alıcı mı, cihazın kendisi mi" söylemiyorsa tahmin etmeyiz.
  return "usb";
}

const isPointer = (d: RawHid): boolean => d.usagePage === 1 && (d.usage === 2 || d.usage === 6);
/** Adından, bilinen türünden ve arayüzlerinden cihazın türü. listed: kimlik listesindeki tür harfi. */
export function detectCategory(fullName: string, parts: readonly RawHid[], brandCategories: readonly Category[] | undefined, listed?: string): Category {
  const name = fullName.replace(/wl ?mouse/gi, "WL"); // marka adındaki "mouse", klavyesini mouse yapmasın
  if (/\bhuan ?63\b|\bying ?(63|75)\b/i.test(name)) return "keyboard";
  if (/\bevo ?x\b/i.test(name)) return "accessory"; // ses kartı
  // Anakart ve kasa ışık denetleyicileri "controller" adını taşır ama oyun kolu değildir.
  if (/\b(led|rgb|argb|aura|lighting|fan|usb audio) ?(led|light|device|controller|control|hub)/i.test(name)) return "accessory";
  // W1 mouse'u klavye arayüzü de bildirir ama mouse'tur; W60, W65, W75 ve W100 klavyedir.
  if (/wraith/i.test(name)) {
    if (/\bw ?1\b/i.test(name)) return "mouse";
    if (/^wraith (klavye|keyboard)/i.test(name) || /\bw ?(60|65|75|100)\b/i.test(name)) return "keyboard";
  }
  if (parts[0]?.vendorId === 0x093a) return "mouse"; // PixArt yalnızca mouse alıcısı ve sensörü üretir
  if (listed === "m" && !/keyboard|klavye/i.test(name)) return "mouse";
  if (listed === "k" && !/mouse/i.test(name)) return "keyboard";
  if (/keyboard|klavye|\b(6[0-9]|75|80|87) ?(he|rx)\b/i.test(name)) return "keyboard";
  if (/mouse|dragonfly|viper|superlight/i.test(name)) return "mouse";
  if (/headset|headphone|kulakl|dac\b|audio|microphone|earphone/i.test(name)) return "audio";
  if (/gamepad|controller|joystick/i.test(name)) return "gamepad";
  if (at(parts, 1, 5) || at(parts, 1, 4)) return "gamepad";
  if (at(parts, 0xff60, 0x61)) return "keyboard";
  const [first] = parts.filter(isPointer).sort((a, b) => (a.interface ?? 0) - (b.interface ?? 0));
  if (first) return first.usage === 2 ? "mouse" : "keyboard";
  return (brandCategories?.length === 1 ? brandCategories[0] : undefined) ?? "accessory";
}

/** Aynı fiziksel cihazın HID arayüzlerini bir araya toplar: numara ve seri numarası aynı olanlar tek cihazdır. */
function collect(raw: readonly RawHid[]): Map<string, RawHid[]> {
  const groups = new Map<string, RawHid[]>();
  for (const d of raw) {
    if (!d || typeof d.vendorId !== "number" || typeof d.productId !== "number" || d.vendorId === 0) continue;
    const key = `${usbKey(d)}:${(d.serialNumber ?? "").trim()}`;
    const group = groups.get(key);
    if (group) group.push(d);
    else groups.set(key, [d]);
  }
  // Aynı cihazın bir arayüzü seri numarasını söylemeyebilir: ayrı bir klavye veya mouse sanılmasın.
  for (const [key, parts] of groups) {
    if (!key.endsWith(":")) continue;
    const twins = [...groups.keys()].filter((k) => k !== key && k.startsWith(key));
    const twin = twins.length === 1 ? groups.get(twins[0] ?? "") : undefined;
    if (!twin) continue;
    twin.push(...parts);
    groups.delete(key);
  }
  return groups;
}
const firstText = (parts: readonly RawHid[], field: "manufacturer" | "product"): string => parts.find((d) => d[field]?.trim())?.[field]?.trim() ?? "";

function toDevice(id: string, parts: readonly RawHid[], head: RawHid): Device {
  const { vendorId, productId } = head;
  const manufacturer = firstText(parts, "manufacturer");
  const product = firstText(parts, "product");
  const key = usbKey(head);
  const said = brandIn(product);
  const print = printOf(parts, product);
  const interfaces: HidPart[] = parts.map((d) => ({ usagePage: d.usagePage ?? 0, usage: d.usage ?? 0, interface: d.interface ?? -1 }));
  const base = { id, vendorId, productId, manufacturer, serial: (head.serialNumber ?? "").trim(), print, interfaces, transport: detectTransport(parts.map((d) => d.path ?? ""), product) };

  const mad = madName(vendorId, productId);
  const table = vendorId === 0x2e3c && productId === 0xc365 ? wraithKeyboard(product) : (KNOWN[key] ?? mad);
  // Aynı numarayı başka markalar da kullanabilir (093a:522c Incott'ta da var): cihaz kendi markasını söylüyorsa ona inanılır.
  const known = table && (!said || said.id === brandIn(table)?.id) ? table : null;
  const headset = headsetName(vendorId, productId);
  const entry = table ? undefined : LISTED.get(key);
  const other = otherProduct(vendorId, product, entry);
  const listed = other ? undefined : entry;
  const brand = findBrand({ vendorId, name: known ?? headset ?? product, manufacturer }, listed?.[0]);
  const short = brand ? shortBrand(brand) : "";

  const both = BOTH.has(key);
  const type = both ? "m" : mad ? "k" : entry?.[1] || KIND.get(key);
  const full = `${manufacturer} ${known ?? ""} ${product}`;
  const out = !headset && notGear(key, parts);
  const category: Category = headset ? "audio" : out ? "accessory" : detectCategory(full, parts, brand?.categories, type);
  const pointing = category === "mouse" || category === "keyboard";

  const sure = out || headset ? null : verified(key, print);
  if (sure) {
    return { ...base, name: sure.name, category: sure.category, brandId: sure.brandId, selfNamed: true, ...(listed?.[0] && listed[0] !== sure.brandId ? { other: true } : {}) };
  }

  // İki sırayı da dene: sonuç değişiyorsa tür kesin değildir.
  const swapped = (): RawHid[] => parts.map((d) => (isPointer(d) ? { ...d, usage: 8 - (d.usage ?? 0) } : d));
  const unsure = !out && (both || (!headset && at(parts, 1, 2) && at(parts, 1, 6) && detectCategory(full, swapped(), brand?.categories, type) !== category));
  const settled = brand && (known || headset || said || listed?.[0] || !inAtkFamily(brand.id));
  const maybe = settled ? null : candidates(head, category);

  // Cihaz yalnızca "2.4G Receiver" ya da "VXE Mouse Dongle" diyorsa model, doğrulanmış listeden yazılır.
  const listedModel = listed?.[2] && brand && brand.id === listed[0] && (vague(product) || vendorId === 0x36a7) ? listed[2] : null;
  const model = listedModel && brand ? (brand.match.test(listedModel) ? listedModel : `${short} ${listedModel}`) : null;
  const plain = known ?? headset ?? model ?? (product && !(vague(product) && brand && !said) ? product : null);
  const noun = category === "mouse" ? "mouse" : category === "keyboard" ? tx("klavye") : tx("cihaz");
  const name = maybe && (!plain || vague(plain)) ? `${candidateNames(maybe)} ${noun}` : (plain ?? (brand ? `${short} ${noun}` : product || tx("Bilinmeyen cihaz {0}", key)));
  // Çip üreticisinin numarası ve genel bir ad: model listeden geliyor, cihaz doğrulamadı.
  const doubt = !out && !headset && !known && pointing && (!!maybe || (chipVendor(vendorId) && !!brand && !said && vague(product)));
  return {
    ...base,
    name,
    category,
    brandId: maybe ? null : (brand?.id ?? null),
    ...(doubt ? { doubt } : {}),
    ...(maybe ? { maybe } : {}),
    ...(other ? { other } : {}),
    ...(said && brand?.id === said.id ? { selfNamed: true } : {}),
    ...(unsure ? { unsure } : {}),
  };
}
/** Bilgisayarın bildirdiği arayüz listesinden takılı cihazlar. */
export const groupDevices = (raw: readonly RawHid[]): Device[] =>
  [...collect(raw)].flatMap(([id, parts]) => (parts[0] ? [toDevice(id, parts, parts[0])] : [])).sort((a, b) => a.name.localeCompare(b.name, "tr"));
