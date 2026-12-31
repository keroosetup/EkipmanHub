import { ghostKey, notGearName } from "../shared/enumerate";
import { isFingerprint, keyUsb, oldKeys } from "../shared/fingerprint";
import { usbKey } from "../shared/hex";
import type { Device } from "../shared/types";
import type { KnownDevice } from "./known";
import type { CustomDevice } from "./storage";

/** Cihaza bağlı kayıtlar; hepsinin anahtarı cihazın kimliğidir. */
export interface Records {
  picks: Readonly<Record<string, unknown>>;
  colors: Readonly<Record<string, string>>;
  photos: Readonly<Record<string, string>>;
  kinds: Readonly<Record<string, "mouse" | "keyboard">>;
  hidden: readonly string[];
  known: readonly KnownDevice[];
  custom: readonly CustomDevice[];
}
const MAPS = ["picks", "colors", "photos", "kinds"] as const;
/** Gerçek bir cihaza ait olabilecek anahtar: yeni kimlik, henüz taşınmamış eski numara ya da 3,5 mm giriş. */
const usable = (key: string): boolean => !key.includes("&") && !ghostKey(key) && (isFingerprint(key) || keyUsb(key) !== null || /^(audio:jack|jack:.*|mic:jack|demo:.*)$/.test(key));
/** Numarası olmayan 3,5 mm girişin ve bilgisayar mikrofonunun eski anahtarları. */
const PLAIN: Readonly<Record<string, string>> = { "0:1": "audio:jack", "0:2": "mic:jack" };
/** Açılışta bir kez: bozuk, geçici örnek kimliğine bağlı, sanal ve yinelenen kayıtlar silinir. Takılı olmayan cihaz silinmez. */
export function tidy<T extends Records>(r: T): T {
  const out = { ...r } as T & Record<(typeof MAPS)[number], Record<string, unknown>>;
  for (const name of MAPS) out[name] = Object.fromEntries(
      Object.entries(r[name])
        .filter(([key]) => usable(key))
        .map(([key, value]) => [PLAIN[key] ?? key, value]),
    ) as never;
  out.hidden = [...new Set(r.hidden)].filter(usable);
  const last = new Map<string, KnownDevice>();
  for (const k of r.known) if (usable(k.key) && !notGearName(k.name) && (last.get(k.key)?.last ?? -1) < k.last) last.set(k.key, k);
  out.known = r.known.filter((k) => last.get(k.key) === k);
  return out;
}
/**
 * Eski sürüm kayıtları yalnızca numarayla (VID:PID) tutuyordu. Numarayı o an tek bir cihaz taşıyorsa kayıt onundur ve kimliğine geçer;
 * iki cihaz taşıyorsa hangisinin olduğu bilinemez, hiçbirine verilmez. Değişen yoksa null.
 */
export function adopt(r: Records, devices: readonly Device[]): Records | null {
  const real = devices.filter((d) => !d.demo && d.vendorId !== 0);
  const alone = real.filter((d) => real.filter((x) => usbKey(x) === usbKey(d)).length === 1);
  let changed = false;
  const out: Records = { ...r };
  for (const d of alone) {
    const old = oldKeys(d);
    for (const name of MAPS) {
      const from = old.find((k) => k in out[name]);
      if (from === undefined) continue;
      const next = { ...out[name] } as Record<string, unknown>;
      if (!(d.id in next)) next[d.id] = next[from];
      for (const k of old) delete next[k];
      Object.assign(out, { [name]: next });
      changed = true;
    }
    if (out.hidden.some((k) => old.includes(k))) {
      out.hidden = [...new Set(out.hidden.map((k) => (old.includes(k) ? d.id : k)))];
      changed = true;
    }
    if (out.known.some((k) => old.includes(k.key))) {
      const mine = out.known.find((k) => k.key === d.id) ?? out.known.find((k) => old.includes(k.key));
      const at = out.known.findIndex((k) => k === mine);
      out.known = out.known.flatMap((k, i) => (i === at ? [{ ...k, key: d.id }] : old.includes(k.key) ? [] : [k]));
      changed = true;
    }
    // İzsiz eski cevap aynı numaralı her markaya uygulanırdı: ait olduğu cihaza bağlanır.
    if (d.print && out.custom.some((c) => c.print === undefined && usbKey(c) === usbKey(d))) {
      const { print } = d;
      out.custom = out.custom.map((c) => (c.print === undefined && usbKey(c) === usbKey(d) ? { ...c, print, maker: d.manufacturer } : c));
      changed = true;
    }
  }
  return changed ? out : null;
}
