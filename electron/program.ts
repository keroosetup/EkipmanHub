import type { ShortcutDetails } from "electron";
import { readdirSync } from "node:fs";
import path from "node:path";
import { BRANDS } from "../src/shared/brands";
import { pickProgram } from "../src/shared/maker";
import { SITES, sitesOf } from "../src/shared/sites";

export interface Shell {
  read(link: string): Pick<ShortcutDetails, "target">;
  exists(file: string): boolean;
  /** Hata yazısı; sorun yoksa boş. */
  open(file: string): Promise<string>;
}
const DEEP = 3;
function links(folder: string, depth = 0): string[] {
  try {
    return readdirSync(folder, { withFileTypes: true }).flatMap((f) => {
      const full = path.join(folder, f.name);
      if (f.isDirectory()) return depth < DEEP ? links(full, depth + 1) : [];
      return /\.lnk$/i.test(f.name) ? [full] : [];
    });
  } catch {
    return [];
  }
}
/** Üreticinin bu bilgisayara kurulu ayar programı. Ekrandan dosya yolu alınmaz: program her seferinde Başlat menüsünden yeniden bulunur. */
export class MakerProgram {
  constructor(
    private readonly folders: readonly string[],
    private readonly shell: Shell,
  ) {}
  private locate(key: string): { name: string; link: string } | null {
    const site = SITES.find((s) => s.key === key && s.download);
    if (!site) return null;
    const works = (link: string): boolean => {
      try {
        const { target } = this.shell.read(link);
        return /\.exe$/i.test(target) && this.shell.exists(target);
      } catch {
        return false;
      }
    };
    const all = new Map(this.folders.flatMap((f) => links(f)).map((link) => [path.basename(link).slice(0, -4), link] as const));
    for (const brand of BRANDS.filter((b) => sitesOf(b.id).some((s) => s.key === key))) {
      const names = [...all.keys()];
      for (let name = pickProgram(names, site, brand); name; name = pickProgram(names, site, brand)) {
        const link = all.get(name);
        if (link && works(link)) return { name, link };
        names.splice(names.indexOf(name), 1);
      }
    }
    return null;
  }
  find(key: string): string | null {
    return this.locate(key)?.name ?? null;
  }
  /** Yalnızca kullanıcı düğmeye basınca çağrılır. */
  async start(key: string): Promise<boolean> {
    const found = this.locate(key);
    return !!found && (await this.shell.open(found.link)) === "";
  }
}
