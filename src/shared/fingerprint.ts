import { hex4, usbKey, type UsbId } from "./hex";
import type { RawHid } from "./types";

/*
 * Cihazın kalıcı kimliği. Listede, seçimlerde ve kayıtlarda TEK anahtar budur. Öncelik:
 *   1. seri numarası             "046d:c092:2058"
 *   2. yolda yazan seri numarası "046d:c092:2058" (USB\…\SERİ, FTDIBUS\…+SERİ, Bluetooth adresi)
 *   3. üretici ve ürün adı       "373b:1040:~atk~atkrs7air"
 * Numara (VID:PID) tek başına kimlik değildir: aynı çipi birçok marka kullanır. Windows'un geçici örnek kimliği
 * (içinde & geçen) hiç kullanılmaz: yuvaya göre değişir.
 */
export interface Instance extends Partial<UsbId> {
  bus: string;
  interface?: number;
  /** Yoldan okunan kalıcı seri numarası; geçici örnek kimliğiyse yoktur. */
  serial?: string;
}
const VID = /(?:vid[_&])(?:[0-9a-f]{2,4})?([0-9a-f]{4})(?![0-9a-f])/i;
const PID = /(?:pid[_&])([0-9a-f]{4})(?![0-9a-f])/i;
/** Çiplerin yazılmamış seri numarası yerine verdiği değerler: aynı model her cihazda aynıdır, kimlik olmaz. */
const FAKE_SERIAL = /^(.)\1*$|^0*(1?2345678?9?0?|123456789abc(def)?|1)$|^(serial|serial ?(no|number)|none|null|n\/?a|default( string)?|unknown|to be filled.*|sn)$/i;
export function realSerial(text: string | undefined | null): string {
  const serial = (text ?? "").trim();
  return serial.length < 4 || serial.includes("&") || FAKE_SERIAL.test(serial) || /[^\x20-\x7e]/.test(serial) ? "" : serial;
}
/** "USB\VID_…", "HID\VID_…", "FTDIBUS\VID_…+PID_…+SERİ\0000", "\\?\hid#vid_…#…#{…}" ve Bluetooth yolları. */
export function readInstance(path: string | undefined): Instance | null {
  const [bus, id, instance = ""] = (path ?? "").replace(/^\\\\[?.]\\/, "").split(/[\\#]/);
  if (!bus || !id) return null;
  const vid = VID.exec(id)?.[1];
  const pid = PID.exec(id)?.[1];
  const part = /mi_([0-9a-f]{2})/i.exec(id)?.[1];
  // FTDI seri numarasını kimliğin içine, Bluetooth LE ise cihazın adresini sona yazar.
  const inside = /^ftdibus$/i.test(bus) ? /pid_[0-9a-f]{4}\+([^+]+)/i.exec(id)?.[1] : /^(hid|bthledevice|bthenum)$/i.test(bus) ? /_([0-9a-f]{12})(?:&|$)/i.exec(id)?.[1] : undefined;
  const serial = realSerial(inside ?? (/^usb$/i.test(bus) && !part ? instance : ""));
  return {
    bus: bus.toUpperCase(),
    ...(vid ? { vendorId: parseInt(vid, 16) } : {}),
    ...(pid ? { productId: parseInt(pid, 16) } : {}),
    ...(part ? { interface: parseInt(part, 16) } : {}),
    ...(serial ? { serial } : {}),
  };
}

const flat = (text: string | undefined): string => (text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export type Prints = UsbId & Pick<RawHid, "serialNumber" | "path" | "manufacturer" | "product">;
export function deviceFingerprint(d: Prints): string {
  const serial = realSerial(d.serialNumber) || readInstance(d.path)?.serial;
  return `${usbKey(d)}:${serial ?? `~${flat(d.manufacturer)}~${flat(d.product)}`}`;
}
/** Ses aygıtları HID listesinden ayrı gelir ve seri numarası bildirmez. */
export const audioFingerprint = (kind: "audio" | "mic", d: UsbId, name: string): string => `${kind}:${usbKey(d)}:~${flat(name)}`;
/** Klavyenin ışık modu sınırı modele aittir; tarayıcı yalnızca ürün adını verir. */
export const modelKey = (d: UsbId & { productName?: string }): string => `${usbKey(d)}:~${flat(d.productName)}`;

const FINGERPRINT = /^((audio|mic):)?[0-9a-f]{4}:[0-9a-f]{4}:[^&]+$/;
export const isFingerprint = (key: string): boolean => FINGERPRINT.test(key);
/** Eski sürümlerin aynı cihaza verdiği kimlikler: onluk "2385:5796" ve seri numarasız "0951:16a4:". */
export function oldKeys(d: UsbId & { id: string; serial: string }): string[] {
  const key = usbKey(d);
  return [`${d.vendorId}:${d.productId}`, `${key}:${d.serial}`, `${key}:`, `audio:${key}`, `mic:${key}`].filter((k) => k !== d.id);
}
/** Kimliğin başındaki numara; eski onluk kayıtlarda da okunur. */
export function keyUsb(key: string): string | null {
  const hex = /^(?:(?:audio|mic):)?([0-9a-f]{4}:[0-9a-f]{4})(?::|$)/.exec(key)?.[1];
  if (hex && (key.length > 9 || !/^\d+:\d+$/.test(key))) return hex;
  const old = /^(\d{1,5}):(\d{1,5})$/.exec(key);
  return old ? `${hex4(Number(old[1]))}:${hex4(Number(old[2]))}` : null;
}

const known = (text: string | undefined): string => flat(text);
/** Aynı fiziksel cihazın arayüzlerini bir araya toplar. */
export function groupInterfaces(raw: readonly RawHid[]): Map<string, RawHid[]> {
  const byUsb = new Map<string, RawHid[][]>();
  /** Aynı seri numarası aynı cihazdır. Seri yoksa birbirini tutan adlar (boş ad herkesle tutar) aynı cihazdır. */
  const same = (group: readonly RawHid[], d: RawHid): boolean => {
    const mine = deviceSerial(d);
    const theirs = group.map(deviceSerial).find(Boolean) ?? "";
    if (mine && theirs) return mine === theirs;
    return (["manufacturer", "product"] as const).every((field) => {
      const names = group.map((g) => known(g[field])).filter(Boolean);
      const name = known(d[field]);
      return !name || !names.length || names.includes(name);
    });
  };
  // Önce kendini en iyi tanıtan arayüzler: seri numarası ve adı olmayan arayüz, sahibi belli olduktan sonra yerleşir.
  const weight = (d: RawHid): number => (deviceSerial(d) ? 4 : 0) + (known(d.product) ? 2 : 0) + (known(d.manufacturer) ? 1 : 0);
  const valid = raw.filter((d) => d && typeof d.vendorId === "number" && typeof d.productId === "number" && d.vendorId !== 0);
  for (const d of [...valid].sort((a, b) => weight(b) - weight(a))) {
    const key = usbKey(d);
    const groups = byUsb.get(key) ?? [];
    byUsb.set(key, groups);
    const fits = groups.filter((g) => same(g, d));
    // Birden çok sahibi olabilecek adsız arayüz tahminle dağıtılmaz; zaten sahibi olan cihazlar listededir.
    if (fits.length > 1) continue;
    if (fits[0]) fits[0].push(d);
    else groups.push([d]);
  }
  const out = new Map<string, RawHid[]>();
  for (const parts of [...byUsb.values()].flat()) {
    const text = (field: "manufacturer" | "product"): string => parts.find((d) => d[field]?.trim())?.[field] ?? "";
    const [head] = parts;
    if (!head) continue;
    const serial = parts.map(deviceSerial).find(Boolean) ?? "";
    const id = deviceFingerprint({ vendorId: head.vendorId, productId: head.productId, serialNumber: serial, manufacturer: text("manufacturer"), product: text("product") });
    // Windows'un verdiği sıra korunur.
    out.set(id, valid.filter((d) => parts.includes(d)));
  }
  return out;
}
export const deviceSerial = (d: Pick<RawHid, "serialNumber" | "path">): string => realSerial(d.serialNumber) || (readInstance(d.path)?.serial ?? "");
