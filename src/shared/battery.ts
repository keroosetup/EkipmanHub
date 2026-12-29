import type { Device } from "./types";

export interface Battery {
  id: string;
  name: string;
  percent: number;
  charging: boolean;
}
interface Read {
  status?: { batteryPercent?: number | null; charging?: boolean | null } | null;
}
export const LOW = 20;
/** Pil bilgisini gerçekten veren cihazlar; demo cihazlar sayılmaz. */
export function batteries(devices: readonly Device[], sessions: Readonly<Record<string, Read | undefined>>, nameOf: (d: Device) => string): Battery[] {
  return devices.flatMap((d) => {
    const status = sessions[d.id]?.status;
    const percent = status?.batteryPercent;
    if (d.demo || percent == null || percent < 0 || percent > 100) return [];
    return [{ id: d.id, name: nameOf(d), percent: Math.round(percent), charging: status?.charging === true }];
  });
}
/** Her boşalmada bir kez haber verir; şarja takılınca veya %30'u geçince yeniden kurulur. */
export class LowBattery {
  private readonly told = new Set<string>();
  feed(list: readonly Battery[]): Battery[] {
    return list.filter((b) => {
      if (b.charging || b.percent >= LOW + 10) {
        this.told.delete(b.id);
        return false;
      }
      if (b.percent > LOW || this.told.has(b.id)) return false;
      this.told.add(b.id);
      return true;
    });
  }
}
