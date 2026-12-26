import { tx } from "./dil";
import { JACK_ID } from "./enumeration";
import type { Product } from "./products";
import type { Category, Peripheral } from "./types";

/** Bu bilgisayara takılmış bir cihaz. Liste yalnızca bu bilgisayarda durur, hiçbir yere gönderilmez. */
export interface KnownDevice { key: string; name: string; category: Category; brandId: string | null; pick?: Product; last: number }
/** Takılı olmayan cihaz seçilince gösterilen yazı. */
export const notPlugged = (c: Category | undefined): string => tx("Bu {0} şu an takılı değil.", c === "keyboard" ? tx("klavye") : c === "mouse" ? "mouse" : c === "audio" ? tx("kulaklık") : c === "mic" ? tx("mikrofon") : tx("cihaz"));
const HOUR = 36e5;
/** Takılı cihazları listeye işler; değişen bir şey yoksa aynı listeyi döndürür (gereksiz kayıt olmaz). */
export function remember(list: readonly KnownDevice[], plugged: readonly { device: Peripheral; name: string; pick?: Product }[], now: number): readonly KnownDevice[] {
  let out: KnownDevice[] | null = null;
  for (const { device: d, name, pick } of plugged) {
    if (d.demo || !["keyboard", "mouse", "audio", "mic"].includes(d.category)) continue;
    // 3,5 mm giriş kimlik bildirmez: ancak kullanıcı modelini seçtiyse kaydedilir ve her model ayrı durur.
    if (d.id === JACK_ID && !pick) continue;
    const key = d.id === JACK_ID ? `jack:${pick!.handle}` : `${d.vendorId}:${d.productId}`, at = (out ?? list).findIndex((k) => k.key === key), old = (out ?? list)[at];
    if (old && old.name === name && old.category === d.category && old.brandId === d.brandId && old.pick?.handle === pick?.handle && now - old.last < HOUR) continue;
    const next: KnownDevice = { key, name, category: d.category, brandId: d.brandId, ...(pick ? { pick } : {}), last: now };
    out ??= [...list]; if (at < 0) out.push(next); else out[at] = next;
  }
  return out ?? list;
}
