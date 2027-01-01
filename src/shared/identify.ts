import { brandById, brandIn, inAtkFamily, shortBrand } from "./brands";
import { shortTitle, type Product } from "./products";
import { usbKey, type UsbId } from "./hex";
import type { Category, Device } from "./types";

/**
 * Birden çok markanın aynı numarayla sattığı alıcılar. Marka numaradan bilinemez: önce adaylar gösterilir,
 * cihaz bağlanınca kendi kimliğini söyler. Kaynak: OpenMouse sürücülerindeki ürün tabloları.
 */
const SHARED: readonly { id: RegExp; brands: readonly string[]; only?: Category }[] = [
  { id: /^1d57:fa(55|60|61)$/, brands: ["attack-shark", "delux", "vortexseries"] },
  { id: /^3151:(4026|402[acd]|5007|503c|504[35])$/, brands: ["attack-shark", "ajazz", "angry-miao", "lingbao", "xinmeng"] },
  { id: /^a8a[45]:/, brands: ["ajazz", "k-snake", "noir-gear"] },
  { id: /^04f3:026[ef]$/, brands: ["amkette", "ryunix"] },
  { id: /^3554:f523$/, brands: ["teevolution", "fantech"] },
  { id: /^373b:/, brands: ["atk", "vxe", "vgn"], only: "mouse" },
  { id: /^373b:/, brands: ["atk", "fgg-madlions", "velota"], only: "keyboard" },
  // Sonix çipli klavyeler: AK820 Pro ile WLMouse Huan63 aynı numarayla geliyor.
  { id: /^0c45:(8009|800a|fdfd|fefe)$/, brands: ["ajazz", "wlmouse"], only: "keyboard" },
  { id: /^373e:/, brands: ["lamzu", "attack-shark", "crdrako", "vancer", "lunafury"] },
];
export function candidates(device: UsbId, category: Category): readonly string[] | null {
  const key = usbKey(device);
  return SHARED.find((s) => s.id.test(key) && (!s.only || s.only === category))?.brands ?? null;
}
/** "ATK / VXE / VGN": en çok üç aday yazılır. */
export const candidateNames = (ids: readonly string[]): string =>
  ids
    .slice(0, 3)
    .map((id) => brandById(id)?.name.replace("FGG Madlions", "MADLIONS") ?? id)
    .join(" / ");

const flat = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** Alıcıların ve çiplerin kendini tanıttığı, modeli söylemeyen sözcükler. */
const FILLER =
  /^((usb|2\.4 ?g(hz)?|wireless|wired|gaming|game|optical|mouse|mice|keyboard|kb|klavye|receiver|dongle([ -]?[a-z]\d?)?\b|adapter|device|composite|hid|interface|[1-8] ?k(hz)?|nano|tower|nearlink|nordic|nk|bluetooth|bt|ble|rgb|mechanical|magnetic|pro|series|smart|speed|link|high|full|compx|sino ?wealth|sonix|yichip|telink|beken|pixart|by ?tech|semico|holtek|areson|instant|evision|gearhub( v5)?|ry6601|cx|for|pc|cihazı|v?\d\.\d+)[\s_,./()+-]*)*$/i;
/** Ad yalnızca markayı ve genel sözcükleri mi söylüyor? "VXE Mouse 1K Dongle" → evet, "VXE R1 Pro" → hayır. */
export function vague(name: string): boolean {
  const brand = brandIn(name);
  const hit = brand?.match.exec(name)?.[0];
  // "Beast X" ve "MAD68" markayı ele verir ama aynı zamanda modeldir: yalnızca markanın kendi adı çıkarılır.
  const rest = brand && hit && flat(brand.name).includes(flat(hit)) ? name.replace(hit, " ") : name;
  return FILLER.test(rest.trim());
}

/** Üreticinin programında "ATK" yazan ama VXE ve VGN markasıyla satılan modeller. */
export function trueName(name: string): string {
  const n = name.trim().replace(/^(\S+) \1\b/i, "$1");
  if (/^((atk|vxe) )*mad r\b/i.test(n)) return n.replace(/^((atk|vxe) )*/i, "VXE ");
  if (/^((atk|vgn) )*(dragonfly )+f\d/i.test(n)) return n.replace(/^((atk|vgn) )*(dragonfly )+/i, "VGN Dragonfly ");
  // Kutusunda "Beast X Max" yazan mouse kendini "BEAST MAX" diye tanıtır; X'siz ad Beast G Max ile karışır.
  if (/^wl ?mouse beast (max|mini)\b/i.test(n)) return n.replace(/^wl ?mouse beast /i, "WLMouse Beast X ");
  // XVX M67 yalnızca "M67" der.
  if (/^m67$/i.test(n)) return "XVX M67";
  return n.replace(/^atk (?=(vxe|vgn|velota|madlions)\b)/i, "");
}
/** Wraith W1, Incott mouse'larıyla aynı numaraları kullanır (alıcı 093a:522c, kablo 093a:622c); kabloyla takılınca kendini yalnızca "W1" diye tanıtır. */
export const isWraithW1 = (vendorId: number, product: string): boolean => vendorId === 0x093a && /^((incott|wraith) )?w ?1\b/i.test(product.trim());
/** Bağlanan cihazın kendisinden okunan marka; sürücü modeli bilmeyip varsayılan ad yazdıysa null. */
export function statedBrand(readName: string): string | null {
  const name = trueName(readName);
  return vague(name) ? null : (brandIn(name)?.id ?? null);
}

/** Ekranda görünen ad: cihazdan okunan model. Okunan ad başka markayı söylüyorsa veya model söylemiyorsa cihazın kendi adı kalır. */
export function liveName(d: Pick<Device, "name" | "brandId" | "demo" | "chosen">, readName: string | null | undefined): string {
  if (!readName || d.demo || d.chosen) return d.name;
  const name = trueName(readName);
  const said = brandIn(name)?.id ?? null;
  if (said && d.brandId && said !== d.brandId) return d.name;
  if (vague(name) && (!vague(d.name) || !d.brandId)) return d.name;
  if (said || !d.brandId) return name;
  // Sürücü yalnızca çip üreticisini ("SinoWealth GM3") ya da çıplak modeli ("RS7 Air") yazdıysa marka bizde bellidir.
  const brand = brandById(d.brandId);
  if (!brand || !vague(d.name)) return d.name;
  return `${shortBrand(brand)} ${name.replace(/^(sino ?wealth|gearhub|compx|areson)\s+/i, "")}`;
}
/** Sürücünün okuduğu marka cihaz kaydına işlenir: ortak alıcıda ve ATK ailesinde cihazın kendi sözü geçerlidir. */
export function settleBrand(d: Device, readName: string | null | undefined): Device {
  if (!readName || d.demo) return d;
  const next = { ...d };
  if (!vague(trueName(readName))) delete next.doubt;
  const said = statedBrand(readName);
  if (!said) return next;
  if (said === d.brandId) {
    delete next.maybe;
  } else if (d.maybe || !d.brandId || (inAtkFamily(d.brandId) && inAtkFamily(said) && !d.selfNamed)) {
    next.brandId = said;
    delete next.maybe;
  }
  return next;
}

/** Numarası markaya değil çip üreticisine ait olanlar: Sonix, SinoWealth, CompX, Yichip, Holtek, Areson, Evision, Nordic, Telink… */
const CHIP_VENDORS = new Set([0x0c45, 0x258a, 0x3554, 0x3151, 0x04d9, 0x1a2c, 0x0416, 0x25a7, 0x320f, 0x1915, 0x248a, 0x30fa, 0x04f3, 0x1d57, 0x0483, 0x342d]);
export const chipVendor = (vendorId: number): boolean => CHIP_VENDORS.has(vendorId);

/** Listedeki model: marka, tür harfi (m, k veya boş) ve varsa model adı. */
export type Listed = readonly [brandId: string, kind: string, model?: string];
/** Listedeki model ile cihazın kendi söylediği ad başka ürünler mi? Öyleyse aynı çipi kullanan bambaşka bir cihazdır. */
export function otherProduct(vendorId: number, product: string, listed: Listed | undefined): boolean {
  if (!listed?.[0] || !chipVendor(vendorId) || vague(product)) return false;
  const said = brandIn(product);
  if (said) return said.id !== listed[0];
  const model = listed[2] ?? "";
  const words = model
    .replace(brandIn(model)?.match ?? /$^/, " ")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);
  return words.length > 0 && !words.some((w) => flat(product).includes(w));
}
/** Seçilen ürünün cihaz adı olarak yazılışı: marka başta geçer. */
export function answerName(p: Product, brandId: string | null): string {
  const title = shortTitle(p);
  const brand = brandById(brandId);
  return !brand || brandIn(title)?.id === brandId ? title : `${shortBrand(brand)} ${title}`;
}
