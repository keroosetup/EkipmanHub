import { dec, tx } from "../shared/i18n";
import type { Lod } from "../shared/types";

const NEVER = 65535;
export function sleepText(seconds: number): string {
  if (seconds === NEVER) return tx("Hiç");
  return seconds < 60 ? tx("{0} sn", seconds) : tx("{0} dk", dec(Number((seconds / 60).toFixed(1))));
}
export const LOD_TEXT: Record<Lod, string> = { Low: tx("Düşük"), Medium: tx("Orta"), High: tx("Yüksek") };
/** Sürücü kitaplığının İngilizce tuş ve görev adları. */
const ACTIONS: Record<string, string> = {
  Left: tx("Sol tuş"),
  Right: tx("Sağ tuş"),
  Middle: tx("Tekerlek"),
  Back: tx("Geri tuşu"),
  Forward: tx("İleri tuşu"),
  "Left Click": tx("Sol tık"),
  "Right Click": tx("Sağ tık"),
  "Middle Click": tx("Orta tık"),
  "Back Click": tx("Geri"),
  "Forward Click": tx("İleri"),
  "Scroll Up": tx("Yukarı kaydır"),
  "Scroll Down": tx("Aşağı kaydır"),
  Disabled: tx("Devre dışı"),
  "DPI Loop": tx("DPI döngüsü"),
  "DPI Cycle": tx("DPI döngüsü"),
  "DPI Up": tx("DPI artır"),
  "DPI Down": tx("DPI azalt"),
  "Volume Up": tx("Ses aç"),
  "Volume Down": tx("Ses kıs"),
  Mute: tx("Sessiz"),
  "Play/Pause": tx("Oynat/duraklat"),
  "Next Track": tx("Sonraki parça"),
  "Previous Track": tx("Önceki parça"),
  "Double Click": tx("Çift tık"),
  "Profile Cycle": tx("Profil değiştir"),
  "Polling Rate Cycle": tx("Hz değiştir"),
  "LOD Cycle": tx("LOD değiştir"),
  Stop: tx("Durdur"),
};
export const actionText = (name: string): string => ACTIONS[name] ?? tx(name);
/** 0,35 mm / 1,2 mm: gereksiz sıfır yazılmaz. */
export function mm(n: number): string {
  const fine = Math.abs(n * 10 - Math.round(n * 10)) > 1e-6;
  return dec(n.toFixed(fine ? 2 : 1));
}
