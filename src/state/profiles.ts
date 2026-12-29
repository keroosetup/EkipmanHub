import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import { asNumber, asText, isDict, parseJson, type Dict, type Parser } from "../shared/parse";
import { COLOR } from "../shared/colors";
import type { Device, KeySetting } from "../shared/types";

/** Bir cihazın bütün ayarları. Dosyaya kaydedilebilir, aynı modele geri yüklenir. */
export interface Profile {
  format: "uph-profile";
  version: 1;
  id: string;
  name: string;
  createdAt: string;
  device: { name: string; vendorId: number; productId: number; category: string };
  settings: Record<string, unknown>;
  /** Klavyede tuş bazlı ayarlar: "satır:sütun" → değerler */
  keys?: Record<string, KeySetting>;
}
const isMm = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 5;
function readKey(raw: unknown): KeySetting | null {
  if (!isDict(raw) || !isMm(raw.travel) || !isDict(raw.rt)) return null;
  const { enabled, press, release } = raw.rt;
  if (typeof enabled !== "boolean" || !isMm(press) || !isMm(release)) return null;
  const color = asText(raw.color);
  return { travel: raw.travel, rt: { enabled, press, release }, ...(color && COLOR.test(color) ? { color } : {}) };
}
function readDevice(raw: unknown): Profile["device"] | null {
  if (!isDict(raw)) return null;
  const vendorId = asNumber(raw.vendorId);
  const productId = asNumber(raw.productId);
  if (vendorId === undefined || productId === undefined) return null;
  return { name: asText(raw.name) ?? "", vendorId, productId, category: asText(raw.category) ?? "" };
}
function readKeys(raw: unknown): Record<string, KeySetting> | null {
  const keys: Record<string, KeySetting> = {};
  if (raw === undefined || raw === null) return keys;
  if (!isDict(raw)) return null;
  for (const [id, value] of Object.entries(raw)) {
    const key = /^\d{1,2}:\d{1,2}$/.test(id) ? readKey(value) : null;
    if (!key) return null;
    keys[id] = key;
  }
  return keys;
}
function build(p: Dict, device: Profile["device"], settings: Dict, keys: Record<string, KeySetting>, id: string): Profile {
  return {
    format: "uph-profile",
    version: 1,
    id,
    name: (asText(p.name) ?? tx("Adsız profil")).slice(0, 60),
    createdAt: asText(p.createdAt) ?? new Date().toISOString(),
    device,
    settings,
    ...(Object.keys(keys).length ? { keys } : {}),
  };
}

/** Dışarıdan gelen dosyayı denetler; hatayı kullanıcıya gösterilecek cümleyle fırlatır. */
export function parseProfile(text: string): Profile {
  const p = parseJson(text);
  if (p === undefined) throw new PlainError(tx("Dosya okunamadı: geçerli bir JSON değil."));
  if (!isDict(p) || p.format !== "uph-profile") throw new PlainError(tx("Bu dosya bir EkipmanHub profili değil."));
  if (p.version !== 1) throw new PlainError(tx("Bu profil programın daha yeni bir sürümüyle kaydedilmiş."));
  const device = readDevice(p.device);
  if (!device || !isDict(p.settings)) throw new PlainError(tx("Profil dosyası eksik: cihaz veya ayar bilgisi yok."));
  const keys = readKeys(p.keys);
  if (!keys) throw new PlainError(tx("Profildeki tuş ayarlarından biri geçersiz."));
  return build(p, device, p.settings, keys, crypto.randomUUID());
}
/** Bu bilgisayarda saklanan profil. */
export const asProfile: Parser<Profile> = (p) => {
  if (!isDict(p) || p.format !== "uph-profile" || p.version !== 1 || !isDict(p.settings)) return undefined;
  const device = readDevice(p.device);
  const keys = readKeys(p.keys);
  return device && keys ? build(p, device, p.settings, keys, asText(p.id) ?? crypto.randomUUID()) : undefined;
};

export const profileFits = (p: Profile, d: Pick<Device, "vendorId" | "productId">): boolean => p.device.vendorId === d.vendorId && p.device.productId === d.productId;
export const profileFileName = (p: Profile): string =>
  `${`${p.device.name} ${p.name}`
    .replace(/[^\p{L}\p{N} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()}.json`;
