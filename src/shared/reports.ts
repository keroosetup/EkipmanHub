import { clean } from "./clean";
import { usbKey } from "./hex";
import { tx } from "./i18n";
import { isGearCategory, type Device } from "./types";

/** Kullanıcının gönderdiği raporlar. Son satır panelin okuduğu veridir; seri numarası ve Windows yolu yazılmaz. */
export const FORM = "https://tally.so/r/J1LlO7";
export interface Trouble {
  at: number;
  text: string;
  /** Aynı hatanın kaç kez görüldüğü. */
  n: number;
}
export function wrongReport(d: Device, right: string, shown: string, version: string, at = Date.now()): string {
  const data = { ekipmanhub: "tani", at, v: version, id: usbKey(d), print: d.print ?? "", maker: d.manufacturer, name: right, shown, category: d.category, link: d.transport };
  return [tx("EkipmanHub yanlış tanıma raporu"), `${tx("Doğrusu")}: ${right}`, `${tx("Uygulamanın yazdığı")}: ${shown}`, JSON.stringify(data)].join("\n");
}
export interface Problem {
  at: number;
  version: string;
  store: boolean;
  kind: string;
  text: string;
  devices: readonly Device[];
  errors: readonly Trouble[];
  failing: ReadonlySet<string>;
}
export function problemReport(p: Problem): string {
  const devices = p.devices
    .filter((d) => isGearCategory(d.category) && !d.internal && !d.demo)
    .slice(0, 12)
    .map((d) => ({ name: clean(d.name), id: usbKey(d), category: d.category, print: d.print ?? "", ...(p.failing.has(d.id) ? { error: true } : {}) }));
  const errors = p.errors.slice(-10).map((e) => ({ at: e.at, text: e.text, n: e.n }));
  const text = p.text.trim();
  return [tx("EkipmanHub sorun raporu"), `${p.kind}: ${text || "-"}`, JSON.stringify({ ekipmanhub: "sorun", at: p.at, v: p.version, store: p.store, kind: p.kind, text, devices, errors })].join("\n");
}
