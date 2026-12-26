import { tx } from "./dil";
import type { Peripheral } from "./types";

export interface Profile {
  format: "uph-profile"; version: 1; id: string; name: string; createdAt: string;
  device: { name: string; vendorId: number; productId: number; category: string };
  settings: Record<string, unknown>;
  /** Klavyede tuş bazlı ayarlar: "satır:sütun" → değerler */
  keys?: Record<string, { travel: number; rt: { enabled: boolean; press: number; release: number }; color?: string }>;
}

/** Dışarıdan gelen JSON'u denetler; hatayı kullanıcıya gösterilecek cümleyle fırlatır. */
export function parseProfile(text: string): Profile {
  let p: Partial<Profile>;
  try { p = JSON.parse(text) as Partial<Profile>; } catch { throw new Error(tx("Dosya okunamadı: geçerli bir JSON değil.")); }
  if (!p || typeof p !== "object" || p.format !== "uph-profile") throw new Error(tx("Bu dosya bir EkipmanHub profili değil."));
  if (p.version !== 1) throw new Error(tx("Bu profil programın daha yeni bir sürümüyle kaydedilmiş."));
  if (!p.device || typeof p.device.vendorId !== "number" || typeof p.device.productId !== "number" || !p.settings || typeof p.settings !== "object") throw new Error(tx("Profil dosyası eksik: cihaz veya ayar bilgisi yok."));
  const keys: NonNullable<Profile["keys"]> = {};
  const mm = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 5;
  for (const [id, v] of Object.entries(p.keys ?? {})) {
    if (!/^\d{1,2}:\d{1,2}$/.test(id) || !v || !mm(v.travel) || !v.rt || typeof v.rt.enabled !== "boolean" || !mm(v.rt.press) || !mm(v.rt.release)) throw new Error(tx("Profildeki tuş ayarlarından biri geçersiz."));
    keys[id] = { travel: v.travel, rt: { enabled: v.rt.enabled, press: v.rt.press, release: v.rt.release }, ...(typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color) ? { color: v.color } : {}) };
  }
  return {
    format: "uph-profile", version: 1, id: crypto.randomUUID(), name: String(p.name ?? tx("Adsız profil")).slice(0, 60), createdAt: String(p.createdAt ?? new Date().toISOString()),
    device: { name: String(p.device.name ?? ""), vendorId: p.device.vendorId, productId: p.device.productId, category: String(p.device.category ?? "") },
    settings: p.settings, ...(Object.keys(keys).length ? { keys } : {}),
  };
}

export const profileFits = (p: Profile, d: Pick<Peripheral, "vendorId" | "productId">): boolean => p.device.vendorId === d.vendorId && p.device.productId === d.productId;
export const profileFileName = (p: Profile): string => `${p.device.name} ${p.name}`.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim() + ".json";
