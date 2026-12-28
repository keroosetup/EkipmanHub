import type { ShortcutDetails } from "electron";
import path from "node:path";

/** Yeni simge uygulama güncellemesiyle gelir ama kısayol, kurulumdaki programın eski simgesini gösterir. */
export interface Disk { exists(p: string): boolean; read(p: string): ShortcutDetails; update(p: string, d: ShortcutDetails): boolean }
/** Yalnızca bu programa ait ve simgesi elle değiştirilmemiş kısayollar yenilenir. Kaç kısayol değiştiğini döndürür. */
export function freshShortcuts(disk: Disk, folders: readonly string[], exe: string, ico: string): number {
  const same = (a: string | undefined, b: string) => !!a && path.win32.normalize(a).toLowerCase() === path.win32.normalize(b).toLowerCase(); let n = 0;
  for (const folder of folders) try {
    const file = path.join(folder, "EkipmanHub.lnk"); if (!disk.exists(file)) continue;
    const now = disk.read(file); if (!same(now.target, exe) || (now.icon && !same(now.icon, exe))) continue;
    if (disk.update(file, { ...now, icon: ico, iconIndex: 0 })) n++;
  } catch { /* okunamayan kısayol olduğu gibi kalır */ }
  return n;
}
