import { JACK_ID } from "../shared/audio-devices";
import { pairKey } from "../shared/hex";
import { tx } from "../shared/i18n";
import { asNumber, asText, isDict, oneOf, type Parser } from "../shared/parse";
import { asProduct, type Product } from "../shared/products";
import { isGearCategory, type Category, type Device } from "../shared/types";

/** Bu bilgisayara takılmış bir cihaz. Liste yalnızca bu bilgisayarda durur, hiçbir yere gönderilmez. */
export interface KnownDevice {
  key: string;
  name: string;
  category: Category;
  brandId: string | null;
  pick?: Product;
  last: number;
}
export const asKnown: Parser<KnownDevice> = (x) => {
  if (!isDict(x)) return undefined;
  const key = asText(x.key);
  const name = asText(x.name);
  const category = oneOf("keyboard", "mouse", "audio", "mic")(x.category);
  const pick = asProduct(x.pick);
  if (!key || !name || !category) return undefined;
  return { key, name, category, brandId: asText(x.brandId) ?? null, ...(pick ? { pick } : {}), last: asNumber(x.last) ?? 0 };
};
/** Takılı olmayan cihaz seçilince gösterilen yazı. */
export function notPlugged(category: Category | undefined): string {
  const noun = category === "keyboard" ? tx("klavye") : category === "mouse" ? "mouse" : category === "audio" ? tx("kulaklık") : category === "mic" ? tx("mikrofon") : tx("cihaz");
  return tx("Bu {0} şu an takılı değil.", noun);
}

const HOUR = 3_600_000;
export interface Plugged {
  device: Device;
  name: string;
  pick?: Product | undefined;
}
/** Takılı cihazları listeye işler; değişen bir şey yoksa aynı listeyi döndürür (gereksiz kayıt olmaz). */
export function remember(list: readonly KnownDevice[], plugged: readonly Plugged[], now: number): readonly KnownDevice[] {
  let out: KnownDevice[] | null = null;
  for (const { device: d, name, pick } of plugged) {
    if (d.demo || !isGearCategory(d.category)) continue;
    // 3,5 mm giriş kimlik bildirmez: ancak kullanıcı modelini seçtiyse kaydedilir ve her model ayrı durur.
    if (d.id === JACK_ID && !pick) continue;
    const key = d.id === JACK_ID ? `jack:${pick?.handle ?? ""}` : pairKey(d);
    const current: readonly KnownDevice[] = out ?? list;
    const at = current.findIndex((k) => k.key === key);
    const old = current[at];
    if (old && old.name === name && old.category === d.category && old.brandId === d.brandId && old.pick?.handle === pick?.handle && now - old.last < HOUR) continue;
    const next: KnownDevice = { key, name, category: d.category, brandId: d.brandId, ...(pick ? { pick } : {}), last: now };
    out ??= [...list];
    if (at < 0) out.push(next);
    else out[at] = next;
  }
  return out ?? list;
}
