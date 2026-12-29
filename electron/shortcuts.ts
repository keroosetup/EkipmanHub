import type { ShortcutDetails } from "electron";
import path from "node:path";

/** Kısayol dosyalarına erişim. */
export interface Links {
  exists(file: string): boolean;
  read(file: string): ShortcutDetails;
  update(file: string, details: ShortcutDetails): boolean;
}
const LINK = "EkipmanHub.lnk";
const samePath = (a: string | undefined, b: string): boolean => !!a && path.win32.normalize(a).toLowerCase() === path.win32.normalize(b).toLowerCase();
/**
 * Yeni simge uygulama güncellemesiyle gelir ama kısayol, kurulumdaki programın eski simgesini gösterir.
 * Yalnızca bu programa ait ve simgesi elle değiştirilmemiş kısayollar yenilenir. Kaç kısayolun değiştiği döner.
 */
export function refreshShortcuts(links: Links, folders: readonly string[], exe: string, icon: string): number {
  let changed = 0;
  for (const folder of folders) {
    const file = path.join(folder, LINK);
    try {
      if (!links.exists(file)) continue;
      const now = links.read(file);
      if (!samePath(now.target, exe) || (now.icon && !samePath(now.icon, exe))) continue;
      if (links.update(file, { ...now, icon, iconIndex: 0 })) changed++;
    } catch {
      // Okunamayan kısayol olduğu gibi kalır.
    }
  }
  return changed;
}
