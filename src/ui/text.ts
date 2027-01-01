import { dec, tx } from "../shared/i18n";
import type { Lod } from "../shared/types";

const NEVER = 65535;
export function sleepText(seconds: number): string {
  if (seconds === NEVER) return tx("Hiç");
  return seconds < 60 ? tx("{0} sn", seconds) : tx("{0} dk", dec(Number((seconds / 60).toFixed(1))));
}
export const LOD_TEXT: Record<Lod, string> = { Low: tx("Düşük"), Medium: tx("Orta"), High: tx("Yüksek") };
/** Sürücülerin İngilizce tuş ve görev adları. Her marka biraz farklı yazıyor: "Left Click", "Left click", "LMB". */
const NAMES: readonly (readonly [names: string, text: string])[] = [
  ["left|left button|lmb", tx("Sol tuş")],
  ["right|right button|rmb", tx("Sağ tuş")],
  ["middle|wheel|wheel button|mmb", tx("Tekerlek")],
  ["back|back button", tx("Geri tuşu")],
  ["forward|forward button", tx("İleri tuşu")],
  ["bottom", tx("Alt tuş")],
  ["fire|fire key", tx("Ateş tuşu")],
  ["dpi button", tx("DPI tuşu")],
  ["profile button", tx("Profil tuşu")],
  ["left click|click", tx("Sol tık")],
  ["right click", tx("Sağ tık")],
  ["middle click|wheel click", tx("Orta tık")],
  ["double click", tx("Çift tık")],
  ["back click|backward", tx("Geri")],
  ["forward click", tx("İleri")],
  ["scroll up|wheel up", tx("Yukarı kaydır")],
  ["scroll down|wheel down", tx("Aşağı kaydır")],
  ["tilt left|wheel tilt left|scroll left", tx("Tekerlek sola")],
  ["tilt right|wheel tilt right|scroll right", tx("Tekerlek sağa")],
  ["disabled|disable", tx("Devre dışı")],
  ["unknown", tx("Bilinmiyor")],
  ["dpi loop|dpi cycle", tx("DPI döngüsü")],
  ["dpi up|dpi+|dpi +", tx("DPI artır")],
  ["dpi down|dpi-|dpi -", tx("DPI azalt")],
  ["volume up", tx("Ses aç")],
  ["volume down", tx("Ses kıs")],
  ["mute", tx("Sessiz")],
  ["play/pause", tx("Oynat/duraklat")],
  ["next track", tx("Sonraki parça")],
  ["previous track", tx("Önceki parça")],
  ["stop", tx("Durdur")],
  ["media player", tx("Medya oynatıcı")],
  ["profile cycle|cycle profiles", tx("Profil değiştir")],
  ["next profile", tx("Sonraki profil")],
  ["previous profile", tx("Önceki profil")],
  ["polling rate cycle", tx("Hz değiştir")],
  ["lod cycle", tx("LOD değiştir")],
  ["calculator", tx("Hesap makinesi")],
  ["my computer", tx("Bilgisayarım")],
  ["mail", tx("E-posta")],
  ["browser back|web back", tx("Tarayıcıda geri")],
  ["browser forward|web forward", tx("Tarayıcıda ileri")],
  ["browser home", tx("Tarayıcı ana sayfası")],
  ["web refresh|refresh|browser refresh", tx("Sayfayı yenile")],
  ["web stop|browser stop", tx("Sayfayı durdur")],
  ["web search|browser search", tx("Arama")],
  ["web favorites|browser favorites", tx("Sık kullanılanlar")],
];
const ACTIONS = new Map(NAMES.flatMap(([names, text]) => names.split("|").map((name) => [name, text] as const)));
const numbered = (kind: string, n: string): string => (kind === "button" ? tx("Tuş {0}", n) : kind === "side" ? tx("Yan tuş {0}", n) : tx("Profil {0}", n));
export function actionText(name: string): string {
  // "Back (5)": parantezdeki, tuşun mouse'taki sırası.
  const [, plain = name, place] = /^(.+?) \((\d+)\)$/.exec(name) ?? [];
  if (place) return `${actionText(plain)} (${place})`;
  const key = plain.toLowerCase();
  const known = ACTIONS.get(key);
  if (known) return known;
  const [, kind, n] = /^(button|side|profile) (\d+)$/.exec(key) ?? [];
  if (kind && n) return numbered(kind, n);
  const [, side, held] = /^(left|right) (alt|ctrl|shift|windows)$/i.exec(plain) ?? [];
  if (side && held) return side.toLowerCase() === "left" ? tx("Sol {0}", held) : tx("Sağ {0}", held);
  return /^custom\b/i.test(plain) ? tx("Özel") : tx(name);
}
/** 0,35 mm / 1,2 mm: gereksiz sıfır yazılmaz. */
export function mm(n: number): string {
  const fine = Math.abs(n * 10 - Math.round(n * 10)) > 1e-6;
  return dec(n.toFixed(fine ? 2 : 1));
}
