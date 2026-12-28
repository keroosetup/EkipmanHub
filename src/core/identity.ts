import { ATK_FAMILY, BRANDS, brandIn } from "./catalog";
import { shortTitle, type Product } from "./products";
import type { Category, Peripheral } from "./types";

/**
 * Birden çok markanın aynı numarayla sattığı alıcılar. Marka numaradan bilinemez: önce adaylar gösterilir,
 * mouse bağlanınca kendi kimliğini söyler. Kaynak: OpenMouse sürücülerindeki ürün tabloları (28.12.2026).
 */
const SHARED: readonly [RegExp, readonly string[], Category?][] = [
  [/^1d57:fa(55|60|61)$/, ["attack-shark", "delux", "vortexseries"]],
  [/^3151:(4026|402[acd]|5007|503c|504[35])$/, ["attack-shark", "ajazz", "angry-miao", "lingbao", "xinmeng"]],
  [/^a8a[45]:/, ["ajazz", "k-snake", "noir-gear"]],
  [/^04f3:026[ef]$/, ["amkette", "ryunix"]],
  [/^3554:f523$/, ["teevolution", "fantech"]],
  [/^373b:/, ["atk", "vxe", "vgn"], "mouse"], [/^373b:/, ["atk", "fgg-madlions", "velota"], "keyboard"],
  // Sonix çipli klavyeler: AK820 Pro ile WLMouse Huan63 aynı numarayla geliyor (kullanıcı bildirdi, 28.12.2026).
  [/^0c45:(8009|800a|fdfd|fefe)$/, ["ajazz", "wlmouse"], "keyboard"],
  [/^373e:/, ["lamzu", "attack-shark", "crdrako", "vancer", "lunafury"]],
];
const hex = (n: number) => n.toString(16).padStart(4, "0");
export const candidates = (vendorId: number, productId: number, category: Category): readonly string[] | null => { const k = `${hex(vendorId)}:${hex(productId)}`; return SHARED.find(([r, , c]) => r.test(k) && (!c || c === category))?.[1] ?? null; };
/** "ATK / VXE / VGN": en çok üç aday yazılır. */
export const candidateNames = (ids: readonly string[]): string => ids.slice(0, 3).map((id) => BRANDS.find((b) => b.id === id)?.name.replace("FGG Madlions", "MADLIONS") ?? id).join(" / ");

/** Alıcıların ve çiplerin kendini tanıttığı, modeli söylemeyen sözcükler. */
const FILLER = /^((usb|2\.4 ?g(hz)?|wireless|wired|gaming|game|optical|mouse|mice|keyboard|kb|klavye|receiver|dongle([ -]?[a-z]\d?)?\b|adapter|device|composite|hid|interface|[1-8] ?k(hz)?|nano|tower|nearlink|nordic|nk|bluetooth|bt|ble|rgb|mechanical|magnetic|pro|series|smart|speed|link|high|full|compx|sino ?wealth|sonix|yichip|telink|beken|pixart|by ?tech|semico|holtek|areson|instant|evision|gearhub( v5)?|ry6601|cx|for|pc|cihazı|v?\d\.\d+)[\s_,./()+-]*)*$/i;
/** Ad yalnızca markayı ve genel sözcükleri mi söylüyor? "VXE Mouse 1K Dongle" → evet, "VXE R1 Pro" → hayır. */
const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export const vague = (name: string): boolean => {
  const b = brandIn(name), hit = b?.match.exec(name)?.[0];
  // "Beast X" ve "MAD68" markayı ele verir ama aynı zamanda modeldir: yalnızca markanın kendi adı çıkarılır.
  return FILLER.test((b && hit && flat(b.name).includes(flat(hit)) ? name.replace(hit, " ") : name).trim());
};

/** Üreticinin programında "ATK" yazan ama VXE ve VGN markasıyla satılan modeller (atk.store, rtings.com, techpowerup.com; 28.12.2026). */
export function trueName(name: string): string {
  const n = name.trim().replace(/^(\S+) \1\b/i, "$1");
  if (/^((atk|vxe) )*mad r\b/i.test(n)) return n.replace(/^((atk|vxe) )*/i, "VXE ");
  if (/^((atk|vgn) )*(dragonfly )+f\d/i.test(n)) return n.replace(/^((atk|vgn) )*(dragonfly )+/i, "VGN Dragonfly ");
  // Kutusunda "Beast X Max" yazan mouse kendini "BEAST MAX" diye tanıtır; X'siz ad Beast G Max ile karışır.
  if (/^wl ?mouse beast (max|mini)\b/i.test(n)) return n.replace(/^wl ?mouse beast /i, "WLMouse Beast X ");
  return n.replace(/^atk (?=(vxe|vgn|velota|madlions)\b)/i, "");
}
/** Bağlanan cihazın kendisinden okunan marka; sürücü modeli bilmeyip varsayılan ad yazdıysa null. */
export const statedBrand = (statusName: string): string | null => { const n = trueName(statusName); return vague(n) ? null : brandIn(n)?.id ?? null; };
/** Ekranda görünen ad: cihazdan okunan model. Okunan ad başka markayı söylüyorsa veya model söylemiyorsa cihazın kendi adı kalır. */
export function liveName(d: Pick<Peripheral, "name" | "brandId" | "demo" | "chosen">, statusName: string | null | undefined): string {
  if (!statusName || d.demo || d.chosen) return d.name;
  const n = trueName(statusName), said = brandIn(n)?.id ?? null;
  if (vague(n) && !vague(d.name)) return d.name;
  if (said && d.brandId && said !== d.brandId) return d.name;
  if (vague(n) && !d.brandId) return d.name;
  // Sürücü yalnızca çip üreticisini ("SinoWealth GM3") ya da çıplak modeli ("RS7 Air") yazdıysa marka bizde bellidir.
  if (!said && d.brandId) { const own = BRANDS.find((b) => b.id === d.brandId)?.name.split(" / ")[0]; return !vague(d.name) || !own ? d.name : `${own} ${n.replace(/^(sino ?wealth|gearhub|compx|areson)\s+/i, "")}`; }
  return n;
}
/** Sürücünün okuduğu marka cihaz kartına işlenir: ortak alıcıda ve ATK ailesinde mouse'un kendi sözü geçerlidir. */
export function settleBrand(d: Peripheral, statusName: string | null | undefined): void {
  if (!statusName || d.demo) return;
  if (!vague(trueName(statusName))) delete d.doubt;
  const said = statedBrand(statusName);
  if (!said || said === d.brandId) { if (said) delete d.maybe; return; }
  if (d.maybe || !d.brandId || (ATK_FAMILY.includes(d.brandId) && ATK_FAMILY.includes(said) && !d.selfNamed)) { d.brandId = said; delete d.maybe; }
}

/** Numarası markaya değil çip üreticisine ait olanlar: Sonix, SinoWealth, CompX, Yichip, Holtek, Areson, Evision, Nordic, PixArt, Telink… */
export const CHIP = new Set([0x0c45, 0x258a, 0x3554, 0x3151, 0x04d9, 0x1a2c, 0x0416, 0x25a7, 0x320f, 0x1915, 0x248a, 0x30fa, 0x04f3, 0x1d57, 0x0483, 0x342d]);
/** Listedeki model ile cihazın kendi söylediği ad başka ürünler mi? Öyleyse aynı çipi kullanan bambaşka bir cihazdır. */
export function otherProduct(vendorId: number, product: string, listed: readonly [string, string, string?] | undefined): boolean {
  if (!listed?.[0] || !CHIP.has(vendorId) || vague(product)) return false;
  const said = brandIn(product); if (said) return said.id !== listed[0];
  const words = (listed[2] ?? "").replace(brandIn(listed[2] ?? "")?.match ?? /$^/, " ").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  return words.length > 0 && !words.some((w) => flat(product).includes(w));
}
/** Seçilen ürünün cihaz adı olarak yazılışı: marka başta geçer. */
export const answerName = (p: Product, brandId: string | null): string => { const t = shortTitle(p), own = BRANDS.find((b) => b.id === brandId)?.name.split(" / ")[0]; return !own || brandIn(t)?.id === brandId ? t : `${own} ${t}`; };
