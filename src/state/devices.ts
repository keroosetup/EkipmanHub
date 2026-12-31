import { DEMO_KEYBOARD, DEMO_MOUSE } from "../drivers/demo";
import { brandById, brandIn, BRANDS, inAtkFamily } from "../shared/brands";
import { groupDevices, isLaptop, sharkReceiver, typed } from "../shared/enumerate";
import { settleBrand } from "../shared/identify";
import { madName } from "../shared/madlions";
import { answers } from "../shared/prints";
import { sameBrand, versionOf, type Product } from "../shared/products";
import { siteFor, type Site } from "../shared/sites";
import { isGearCategory, isPointing, type Device, type RawHid } from "../shared/types";
import type { HubState, Sessions } from "./hub";
import type { CustomDevice } from "./storage";

export interface DeviceInputs {
  raw: readonly RawHid[];
  audio: readonly Device[];
  showDemo: boolean;
  custom: readonly CustomDevice[];
  sessions?: Sessions;
  kinds?: Readonly<Record<string, "mouse" | "keyboard">>;
}
/** Aynı USB ses aygıtı hem HID hem ses listesinde olabilir; tek kayıt gösterilir. */
function withAudio(hid: readonly Device[], audio: readonly Device[], laptop: boolean): Device[] {
  const list = [...hid];
  for (const a of audio) {
    const at = list.findIndex((h) => h.vendorId === a.vendorId && h.productId === a.productId);
    const twin = list[at];
    if (twin && a.category !== "mic") {
      const named = a.brandId && !twin.brandId ? { name: a.name, brandId: a.brandId, transport: a.transport } : {};
      // Aynı kulaklık hangi listeden gelirse gelsin tek kimlik taşır.
      list[at] = { ...twin, id: a.id, category: "audio", ...(a.audioMatch === undefined ? {} : { audioMatch: a.audioMatch }), ...named };
      continue;
    }
    if (twin) list.splice(at, 1);
    list.push(a.loose && laptop ? { ...a, internal: true } : a);
  }
  return list;
}
/** Hem klavye hem mouse arayüzü olan tanınmayan cihaz: mouse zaten belliyse bu klavyedir, klavye belliyse mouse. */
function settleUnsure(list: readonly Device[]): Device[] {
  const sure = (category: "mouse" | "keyboard"): boolean => list.some((d) => d.category === category && !d.unsure);
  const mouse = sure("mouse");
  const keyboard = sure("keyboard");
  return list.map((d) => (d.unsure && mouse !== keyboard ? { ...d, category: mouse ? "keyboard" : "mouse" } : d));
}
/** Kullanıcının "bu hangisi?" cevabı. */
function withAnswer(d: Device, answer: CustomDevice, was: string | null): Device {
  const { maybe: _maybe, doubt: _doubt, photo: _photo, ...rest } = d;
  // Başka markanın sürücüsü, aynı çipi kullanan bu cihaza bağlanmaz.
  const other = was && answer.brandId !== was && !(inAtkFamily(was) && inAtkFamily(answer.brandId));
  return { ...rest, name: answer.name, brandId: answer.brandId, category: answer.category, chosen: true, ...(answer.photo ? { photo: answer.photo } : {}), ...(other ? { other: true } : {}) };
}
function refine(device: Device, s: DeviceInputs): Device {
  const session = s.sessions?.[device.id];
  const answer = s.custom.find((c) => answers(c, device));
  const fixed = s.kinds?.[device.id];
  let d = device;
  // Mouse alıcıları klavye arayüzü de bildirir; bağlanan sürücü türü kesin bilir.
  if (session?.client && isPointing(d.category) && !typed(d)) d = { ...d, category: session.kind };
  d = settleBrand(d, session?.client ? session.status?.name : null);
  if (answer) d = withAnswer(d, answer, device.brandId);
  return fixed && isPointing(d.category) ? { ...d, category: fixed } : d;
}
function build(s: DeviceInputs): Device[] {
  return settleUnsure(withAudio(groupDevices(s.raw), s.audio, isLaptop(s.raw))).map((d) => refine(d, s));
}

/** Oturumların cihaz listesini etkileyen bölümü: her ayar değişiminde liste baştan kurulmasın. */
const sessionSign = (sessions: Sessions | undefined): string =>
  JSON.stringify(Object.entries(sessions ?? {}).map(([id, x]) => (x?.client ? [id, x.kind, x.status?.name ?? ""] : [id])));
let cache: { inputs: DeviceInputs; sign: string; plain: Device[]; withDemo: Device[] } | null = null;
/** Takılı bütün cihazlar, bilinen her şey işlenmiş olarak. Girdiler değişmediyse aynı liste döner. */
export function allDevices(s: DeviceInputs): readonly Device[] {
  const sign = sessionSign(s.sessions);
  const old = cache;
  const fresh = !old || old.inputs.raw !== s.raw || old.inputs.audio !== s.audio || old.inputs.custom !== s.custom || old.inputs.kinds !== s.kinds || old.sign !== sign;
  if (fresh) {
    const plain = build(s);
    cache = { inputs: s, sign, plain, withDemo: [...plain, DEMO_MOUSE, DEMO_KEYBOARD] };
  }
  const now = cache ?? old;
  return (s.showDemo ? now?.withDemo : now?.plain) ?? [];
}
export const realDevices = (s: DeviceInputs): readonly Device[] => allDevices({ ...s, showDemo: false });
export const deviceById = (s: DeviceInputs, id: string): Device | undefined => allDevices(s).find((d) => d.id === id);
export const pickOf = (s: Pick<HubState, "picks">, d: Pick<Device, "id">): Product | undefined => s.picks[d.id];

/** Ürünün markası: mağaza satıcı adı ya da başlığın başı. */
const productBrand = (p: Product): string | null => BRANDS.find((b) => sameBrand(p, b.name))?.id ?? null;
/** Cihazın markası; kendisi söylemiyorsa kullanıcının seçtiği modelin markası. */
export const brandFor = (d: Device, pick: Product | undefined): string | null => d.brandId ?? (pick ? productBrand(pick) : null);
/** Cihazın üretici sayfası; kullanıcı modeli listeden seçtiyse onun markası geçerlidir. */
export function deviceSite(d: Device, pick: Product | undefined): Site | null {
  if (d.demo) return null;
  const chosen = pick ? productBrand(pick) : null;
  const id = d.brandId ?? chosen ?? (d.category === "mouse" ? d.maybe?.[0] : null) ?? null;
  if (id === "fgg-madlions") return siteFor(id, d.category, madName(d.vendorId, d.productId) ?? "");
  const name = d.maybe && !chosen ? `${brandById(id)?.name ?? ""} mouse` : d.name;
  return siteFor(id, d.category, `${name} ${pick?.title ?? ""}`);
}
/** Kimliğinden markası belli olan cihaza başka markanın modeli verilemez: RS7 takılıyken W65, VXE R1 takılıyken ATK A9 seçili kalmasın. */
export function pickFits(d: Pick<Device, "brandId"> & Partial<Device>, p: Product): boolean {
  const usb = { vendorId: d.vendorId ?? 0, productId: d.productId ?? 0 };
  if (!d.brandId) {
    if (sharkReceiver(usb) || !d.maybe) return true;
    return d.maybe.some((id) => {
      const brand = brandById(id);
      return !!brand && sameBrand(p, brand.name);
    });
  }
  const own = brandById(d.brandId);
  if (!own) return true;
  const said = brandIn(p.title);
  // MAD68 ile MAD68 V2'nin numarası ayrıdır: önceden seçilmiş öteki sürüm geçerli sayılmaz.
  if (own.id === "fgg-madlions") {
    const name = madName(usb.vendorId, usb.productId);
    if (name && versionOf(name) !== versionOf(p.title)) return false;
  }
  // ATK mağazası VXE ve VGN'i de satar ("ATK VXE MAD R"): başlıkta geçen marka esas alınır.
  if (inAtkFamily(own.id) && said && inAtkFamily(said.id)) {
    const sister = BRANDS.some((b) => b.id !== "atk" && inAtkFamily(b.id) && b.match.test(p.title));
    return own.match.test(p.title) || (said.id === "atk" && own.id === "atk" && !sister);
  }
  return sameBrand(p, own.name) || said?.id === own.id;
}

/** Hawk, Quantum gibi markaların bir kısmı USB'de yalnızca "Gaming Keyboard" der; onlar da görünsün ki markası yazılabilsin. */
const looksGaming = (d: Device): boolean => isPointing(d.category) && /gaming|gamer|mechanical|mekanik|optical mouse/i.test(`${d.manufacturer} ${d.name}`);
/**
 * Ana sayfa: klavye, mouse, kulaklık ve mikrofon. Tanınmayan klavye (mouse) yalnızca tanınan bir klavye (mouse) yokken görünür;
 * markası oradan yazılır.
 */
export function mainDevices(all: readonly Device[], s: Pick<HubState, "sessions" | "showUnknown" | "picks">): Device[] {
  // Dizüstünün kendi hoparlörü ve mikrofonu takılı ürün değildir. Girişe takılan kulaklığın modeli seçildiyse kart kalır.
  const devices = all.filter((d) => !d.internal || s.showUnknown || !!pickOf(s, d));
  const isKnown = (d: Device): boolean => {
    if (!isGearCategory(d.category)) return false;
    if (d.demo || !isPointing(d.category) || s.showUnknown) return true;
    return looksGaming(d) || !!d.brandId || !!d.maybe || !!d.chosen || !!s.sessions[d.id]?.client || !!pickOf(s, d);
  };
  const known = new Set(devices.filter(isKnown));
  return devices.filter((d) => known.has(d) || (isPointing(d.category) && ![...known].some((k) => !k.demo && k.category === d.category)));
}
