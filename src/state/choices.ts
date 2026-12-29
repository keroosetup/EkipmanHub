import { answers } from "../shared/prints";
import { pairKey } from "../shared/hex";
import type { Product } from "../shared/products";
import { isPointing, type Device, type Macro } from "../shared/types";
import { allDevices } from "./devices";
import { getHub, setHub } from "./hub";
import type { Profile } from "./profiles";
import { connect } from "./sessions";
import { saved, type CustomDevice } from "./storage";

/* Kullanıcının seçimleri: hepsi bu bilgisayarda saklanır. */
export function setDemo(showDemo: boolean): void {
  saved.demo.set(showDemo);
  setHub((s) => ({ showDemo, view: !showDemo && s.view.page === "device" && s.view.id.startsWith("demo:") ? { page: "home" } : s.view }));
}
export function setShowUnknown(showUnknown: boolean): void {
  saved.showUnknown.set(showUnknown);
  setHub({ showUnknown });
}
export function setHidden(hidden: readonly string[]): void {
  saved.hidden.set([...hidden]);
  setHub({ hidden });
}
export function setBatteryAlert(batteryAlert: boolean): void {
  saved.batteryAlert.set(batteryAlert);
  setHub({ batteryAlert });
}
export function setColor(key: string, color: string): void {
  const colors = { ...getHub().colors, [key]: color };
  saved.colors.set(colors);
  setHub({ colors });
}
/** Rampage mouse'ları (Instant yongası) markasını ancak kullanıcıdan öğrenir. */
const INSTANT = 0x30fa;
/** Kullanıcının elle seçtiği ürün; otomatik eşleşmenin önüne geçer. */
export function setPick(key: string, product: Product | null): void {
  const picks = { ...getHub().picks };
  const colors = { ...getHub().colors };
  if (product) picks[key] = product;
  else delete picks[key];
  delete colors[key];
  saved.picks.set(picks);
  saved.colors.set(colors);
  setHub({ picks, colors });
  if (!product) return;
  // Marka seçilince sürücüsü bulunabilen cihaz yeniden denenir (adını söylemeyen Rampage mouse'ları gibi).
  for (const d of allDevices(getHub())) {
    if (pairKey(d) === key && isPointing(d.category) && (!getHub().sessions[d.id]?.client || d.vendorId === INSTANT)) void connect(d.id, true);
  }
}
/** Kullanıcının "bu aslında mouse" düzeltmesi. */
export function setKind(d: Device, kind: "mouse" | "keyboard"): void {
  const kinds = { ...getHub().kinds, [pairKey(d)]: kind };
  saved.kinds.set(kinds);
  setHub({ kinds });
  void connect(d.id, true);
}
function saveCustom(custom: readonly CustomDevice[]): void {
  saved.custom.set([...custom]);
  setHub({ custom });
}
const reconnect = (d: Device): void => {
  if (getHub().sessions[d.id]) void connect(d.id, true);
};
/** "Bu hangisi?" cevabı: cihaz bu bilgisayarda artık bu adla tanınır ve gerekirse doğru sürücüyle yeniden bağlanır. */
export function answer(device: Device, name: string, brandId: string | null, photo?: Product): void {
  const key = pairKey(device);
  if (getHub().picks[key]) setPick(key, null);
  const { vendorId, productId, category, print } = device;
  const next: CustomDevice = { vendorId, productId, name, brandId, category, ...(print ? { print } : {}), ...(photo ? { photo } : {}) };
  saveCustom([...getHub().custom.filter((c) => !answers(c, next)), next]);
  reconnect(device);
}
export function forgetAnswer(device: Device): void {
  saveCustom(getHub().custom.filter((c) => !answers(c, device)));
  reconnect(device);
}
export function forgetKnown(key: string): void {
  const known = getHub().known.filter((k) => k.key !== key);
  saved.known.set(known);
  setHub({ known });
}
export function saveProfiles(profiles: readonly Profile[]): boolean {
  setHub({ profiles });
  return saved.profiles.set([...profiles]);
}
export function saveMacros(macros: readonly Macro[]): boolean {
  setHub({ macros });
  return saved.macros.set([...macros]);
}
/** Cihaz görselini saklar; yer yetmezse eskisini koruyup false döner. */
export function setPhoto(key: string, data: string | null): boolean {
  const photos = { ...getHub().photos };
  if (data) photos[key] = data;
  else delete photos[key];
  if (!saved.photos.set(photos)) return false;
  setHub({ photos });
  return true;
}
