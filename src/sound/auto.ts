import PROGRAMS from "../shared/data/programs.json";
import type { AutoMode, AutoRule } from "../state/storage";

/** Öndeki programa göre ses modunu seçer. Oyunun içine bakılmaz; yalnızca Windows'un öndeki pencerenin program adı kullanılır. */
export interface Match {
  app: string;
  name: string;
  mode: AutoMode;
}
export const appKey = (app: string): string => app.trim().toLowerCase().replace(/\.exe$/, "");
/** Kendiliğinden tanınanlar: program adı (küçük harf, .exe yok) → ekranda görünen ad. */
export const KNOWN = PROGRAMS as Record<Exclude<AutoMode, "off">, Record<string, string>>;
/** Kullanıcının kuralı her zaman öndedir. */
export function matchApp(app: string, rules: readonly AutoRule[]): Match | null {
  const key = appKey(app);
  const own = rules.find((r) => appKey(r.app) === key);
  if (own) return { app: key, name: own.name, mode: own.mode };
  for (const mode of ["game", "film", "music"] as const) {
    const name = Object.hasOwn(KNOWN[mode], key) ? KNOWN[mode][key] : undefined;
    if (name) return { app: key, name, mode };
  }
  return null;
}
const ENTER = 2000;
const LEAVE = 12000;
const sameMatch = (a: Match | null, b: Match | null): boolean => a?.app === b?.app && a?.mode === b?.mode;
/** Kısa pencere geçişlerinde ses gidip gelmesin: mod programda 2 saniye durunca açılır, 12 saniye uzak kalınca bırakılır. */
export class AutoSwitch {
  private now: Match | null = null;
  private next: Match | null = null;
  private since = 0;
  /** undefined: değişiklik yok. null: kullanıcının kendi moduna dön. */
  feed(app: string, time: number, rules: readonly AutoRule[]): Match | null | undefined {
    if (["ekipmanhub", "electron"].includes(appKey(app))) {
      this.since = time;
      return undefined;
    }
    const hit = matchApp(app, rules);
    if (!sameMatch(hit, this.next)) {
      this.next = hit;
      this.since = time;
    }
    if (sameMatch(hit, this.now) || time - this.since < (hit ? ENTER : LEAVE)) return undefined;
    this.now = hit;
    return hit;
  }
  reset(): void {
    this.now = null;
    this.next = null;
    this.since = 0;
  }
}
