import type { Peripheral } from "./types";
export interface Battery { id: string; name: string; percent: number; charging: boolean }
type Read = { status?: { batteryPercent?: number | null; charging?: boolean | null; name?: string } | null } | undefined;
export const LOW = 20;
/** Pil bilgisini gerçekten veren cihazlar; demo cihazlar sayılmaz. */
export const batteries = (devices: readonly Peripheral[], sessions: Record<string, Read>, nameOf: (d: Peripheral) => string): Battery[] =>
  devices.flatMap((d) => { const st = sessions[d.id]?.status, p = st?.batteryPercent; return d.demo || p == null || p < 0 || p > 100 ? [] : [{ id: d.id, name: nameOf(d), percent: Math.round(p), charging: !!st?.charging }]; });
/** Her boşalmada bir kez haber verir; şarja takılınca veya %30'u geçince yeniden kurulur. */
export class LowBattery {
  private told = new Set<string>();
  feed(list: readonly Battery[]): Battery[] {
    return list.filter((b) => { if (b.charging || b.percent >= LOW + 10) { this.told.delete(b.id); return false; } if (b.percent > LOW || this.told.has(b.id)) return false; this.told.add(b.id); return true; });
  }
}
