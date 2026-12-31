import { readFileSync } from "node:fs";
import { BRANDS, GEAR_TEXT, shortBrand } from "../src/shared/brands";
import { listedIds } from "../src/shared/enumerate";
import MAD from "../src/shared/data/madlions.json";
import SHOPS from "../src/shared/data/shops.json";
import { headsetList } from "../src/shared/headsets";
import { hex4 } from "../src/shared/hex";
import { brandIn } from "../src/shared/brands";
import { gearOf } from "../src/shared/offered";
import type { Gear, RawHid } from "../src/shared/types";

/** Uygulamanın bildiği tek bir ürün. Beklenen marka ve model, tanıma kodundan değil veri dosyalarından gelir. */
export interface Urun {
  tip: Gear;
  brandId: string;
  marka: string;
  model: string;
  vid: number;
  pid: number;
  /** Cihazın USB'de söylediği ad; söylemiyorsa boş. */
  usb: string;
  sayfalar: [number, number][];
  /** kimlik: doğrulanmış VID:PID. marka: numarası bilinmiyor, markanın adıyla denenir. */
  kaynak: "kimlik" | "marka";
}
type Row = [number, number, string, "k" | "m", [number, number | null][]];
const said = new Map((JSON.parse(readFileSync(new URL("./cihazlar.json", import.meta.url), "utf8")) as Row[]).map((r) => [`${hex4(r[0])}:${hex4(r[1])}`, r]));
const name = (id: string): string => BRANDS.find((b) => b.id === id)?.name ?? "(birden çok marka)";
export function urunler(): Urun[] {
  const list = new Map<string, Urun>();
  const add = (u: Urun): void => void list.set(`${u.tip}:${u.vid}:${u.pid}:${u.kaynak === "marka" ? u.brandId + u.model : ""}`, u);
  for (const [key, [brandId, kind, model]] of listedIds()) {
    const row = said.get(key);
    const [vid, pid] = key.split(":").map((h) => parseInt(h, 16)) as [number, number];
    const letter = kind || row?.[3];
    if (!letter) continue;
    add({ tip: letter === "k" ? "keyboard" : "mouse", brandId, marka: name(brandId), model: model ?? "", vid, pid, usb: row?.[2] ?? "", sayfalar: (row?.[4] ?? []).map(([p, u]) => [p, u ?? 1]), kaynak: "kimlik" });
  }
  for (const [pid, model] of Object.entries(MAD)) add({ tip: "keyboard", brandId: "fgg-madlions", marka: name("fgg-madlions"), model: `MADLIONS ${model}`, vid: 0x373b, pid: parseInt(pid, 16), usb: model.split(" ")[0]!, sayfalar: [], kaynak: "kimlik" });
  for (const h of headsetList()) add({ tip: "audio", brandId: brandIn(h.name)?.id ?? "", marka: brandIn(h.name)?.name ?? "?", model: h.name, vid: h.vendorId, pid: h.productId, usb: "USB Audio", sayfalar: [], kaynak: "kimlik" });
  for (const p of SHOPS.fixed) {
    const brand = brandIn(p.vendor);
    const tip = gearOf(p);
    if (brand && tip) add({ tip, brandId: brand.id, marka: brand.name, model: p.title, vid: 0x9999, pid: 0x10, usb: `${p.title} ${tip === "keyboard" ? "Keyboard" : "Mouse"}`, sayfalar: [], kaynak: "marka" });
  }
  const has = new Set([...list.values()].map((u) => `${u.brandId}:${u.tip}`));
  const NOUN: Record<Gear, string> = { keyboard: "Keyboard", mouse: "Mouse", audio: "Headset", mic: "Microphone" };
  for (const b of BRANDS) for (const tip of b.categories) if (!has.has(`${b.id}:${tip}`)) add({ tip, brandId: b.id, marka: b.name, model: `(${GEAR_TEXT[tip]}, model numarası kayıtlı değil)`, vid: 0x9999, pid: 0x11, usb: b.id === "blue" ? "Yeti Stereo Microphone" : `${shortBrand(b)} ${NOUN[tip]}`, sayfalar: [], kaynak: "marka" });
  const order: Gear[] = ["mouse", "keyboard", "audio", "mic"];
  return [...list.values()].sort((a, b) => order.indexOf(a.tip) - order.indexOf(b.tip) || a.marka.localeCompare(b.marka, "tr") || a.model.localeCompare(b.model, "tr") || a.vid - b.vid || a.pid - b.pid);
}
/** Ürün takılınca Windows'un bildirdiği arayüzler. port: her takışta değişen geçici kimlik. */
export function tak(u: Urun, port = "7&1a2b", serial = ""): RawHid[] {
  const main: [number, number] = [1, u.tip === "keyboard" ? 6 : 2];
  return [main, ...u.sayfalar.filter(([p, x]) => !(p === 1 && x === main[1]))].map(([usagePage, usage], i) => ({
    vendorId: u.vid, productId: u.pid, product: u.usb, manufacturer: "", serialNumber: serial, usagePage, usage, interface: i,
    path: `\\\\?\\hid#vid_${hex4(u.vid)}&pid_${hex4(u.pid)}&mi_0${i % 10}#${port}&0&000${i % 10}#{4d1e55b2}`,
  }));
}
export const sesli = (t: Urun["tip"]): boolean => t === "audio" || t === "mic";
/** Ses aygıtlarının Windows listesindeki satırı. */
export function sesSatiri(u: Urun): { kind: string; label: string; deviceId: string } {
  const id = `(${hex4(u.vid)}:${hex4(u.pid)})`;
  return u.tip === "mic" ? { kind: "audioinput", label: `Mikrofon (${u.usb}) ${id}`, deviceId: "m" } : { kind: "audiooutput", label: `Kulaklık (${u.usb}) ${id}`, deviceId: "h" };
}
