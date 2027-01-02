import type { Rgb } from "../shared/colors";

/*
 * USB'nin ortak ışık standardı (HID Lighting and Illumination, "LampArray"): Windows'un Dinamik Aydınlatması da bunu kullanır.
 * Bütün ürünlerde komut aynıdır, markaya özel hiçbir şey gönderilmez. Renk cihazın belleğine yazılmaz, elektrik kesilince silinir.
 * Kaynak: USB HID Usage Tables 1.4, bölüm 26; microsoft/ArduinoHidForWindows.
 */
const PAGE = 0x59;
const U = { array: 0x01, count: 0x03, kind: 0x07, interval: 0x08, lamp: 0x21, x: 0x23, red: 0x28, green: 0x29, blue: 0x2a, level: 0x2b, setRed: 0x51, setGreen: 0x52, setBlue: 0x53, setLevel: 0x54, flags: 0x55, from: 0x61, to: 0x62, own: 0x71 } as const;
const MAX_LAMPS = 4096;

interface Field {
  bit: number;
  size: number;
}
export interface Report {
  id: number;
  bytes: number;
  fields: ReadonlyMap<number, Field>;
}
/** Bildirilen her raporun içinde hangi değerin kaçıncı bitte durduğu. */
export function readReports(collections: readonly HIDCollectionInfo[]): Report[] {
  const found = new Map<number, Report>();
  const visit = (list: readonly HIDCollectionInfo[]): void => {
    for (const c of list) {
      for (const r of c.featureReports ?? []) {
        const id = r.reportId ?? 0;
        const fields = new Map<number, Field>();
        let bit = 0;
        for (const item of r.items ?? []) {
          const size = item.reportSize ?? 0;
          for (let i = 0; i < (item.reportCount ?? 0); i++, bit += size) {
            if (item.isConstant) continue;
            const usage = item.isRange ? (item.usageMinimum ?? 0) + i : (item.usages?.[i] ?? item.usages?.at(-1) ?? 0);
            if (usage >>> 16 === PAGE && !fields.has(usage & 0xffff)) fields.set(usage & 0xffff, { bit, size });
          }
        }
        // Aynı rapor hem üst hem alt bölümde bildirilebilir: dolu olanı tutulur.
        if (fields.size > (found.get(id)?.fields.size ?? 0)) found.set(id, { id, bytes: Math.ceil(bit / 8), fields });
      }
      visit(c.children ?? []);
    }
  };
  visit(collections);
  return [...found.values()];
}
const pick = (view: DataView, f: Field | undefined): number => {
  let value = 0;
  if (f) for (let i = f.size - 1; i >= 0; i--) { const at = f.bit + i; if (at >> 3 < view.byteLength) value = value * 2 + ((view.getUint8(at >> 3) >> (at & 7)) & 1); }
  return value;
};
function pack(report: Report, values: readonly (readonly [number, number])[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(report.bytes);
  for (const [usage, value] of values) {
    const f = report.fields.get(usage);
    if (!f) continue;
    const top = Math.min(value, 2 ** f.size - 1);
    for (let i = 0; i < f.size; i++) if (Math.floor(top / 2 ** i) % 2) out[(f.bit + i) >> 3]! |= 1 << ((f.bit + i) & 7);
  }
  return out;
}

export const isLampArray = (d: Pick<HIDDevice, "collections">): boolean => d.collections.some((c) => c.usagePage === PAGE && c.usage === U.array);
/** Klavye, mouse ve oyun kolunun ışığı kendi sayfasından ayarlanır; burada yalnızca kasa parçaları durur. */
const OTHER_PAGE = new Set([1, 2, 3]);
export class LampArray {
  private constructor(
    readonly device: HIDDevice,
    readonly lamps: number,
    readonly kind: number,
    /** İki renk arasında beklenmesi gereken en kısa süre, ms. */
    readonly rest: number,
    private readonly levels: readonly [number, number, number, number],
    private readonly range: Report,
    private readonly control: Report,
  ) {}
  get inCase(): boolean {
    return !OTHER_PAGE.has(this.kind);
  }
  /** Cihazı tanır. Standart eksik uygulanmışsa null: öyle bir cihaza hiçbir şey yazılmaz. */
  static async open(device: HIDDevice): Promise<LampArray | null> {
    const reports = readReports(device.collections);
    const having = (...usages: number[]): Report | undefined => reports.find((r) => usages.every((u) => r.fields.has(u)));
    const about = having(U.count, U.kind);
    const range = having(U.from, U.to, U.setRed, U.setGreen, U.setBlue, U.setLevel, U.flags);
    const control = having(U.own);
    if (!about || !range || !control) return null;
    if (!device.opened) await device.open();
    const ask = async (r: Report): Promise<DataView> => {
      const view = await device.receiveFeatureReport(r.id);
      // Numaralı raporda ilk bayt raporun numarasıdır.
      const skip = r.id ? 1 : 0;
      return new DataView(view.buffer, view.byteOffset + skip, Math.max(0, view.byteLength - skip));
    };
    const info = await ask(about);
    const read = (u: number): number => pick(info, about.fields.get(u));
    const lamps = read(U.count);
    if (lamps < 1 || lamps > MAX_LAMPS) return null;
    // Renklerin kaç kademesi olduğu ilk lambadan okunur.
    const want = reports.find((r) => r.fields.has(U.lamp) && r.fields.size === 1);
    const lamp = having(U.lamp, U.red, U.level);
    let levels: [number, number, number, number] = [255, 255, 255, 1];
    if (want && lamp) {
      await device.sendFeatureReport(want.id, pack(want, [[U.lamp, 0]]));
      const view = await ask(lamp);
      const level = (u: number): number => pick(view, lamp.fields.get(u));
      levels = [level(U.red), level(U.green), level(U.blue), level(U.level) || 1];
    }
    return new LampArray(device, lamps, read(U.kind), Math.ceil(read(U.interval) / 1000), levels, range, control);
  }
  /** own: ışığı cihaz kendisi yönetir (açıldığındaki hali). */
  async setOwn(own: boolean): Promise<void> {
    await this.device.sendFeatureReport(this.control.id, pack(this.control, [[U.own, own ? 1 : 0]]));
  }
  /** Bütün lambalara tek renk. */
  async paint([r, g, b]: Rgb): Promise<void> {
    const [reds, greens, blues, top] = this.levels;
    const scaled = (v: number, max: number): number => Math.round((v / 255) * max);
    await this.device.sendFeatureReport(
      this.range.id,
      pack(this.range, [[U.flags, 1], [U.from, 0], [U.to, this.lamps - 1], [U.setRed, scaled(r, reds)], [U.setGreen, scaled(g, greens)], [U.setBlue, scaled(b, blues)], [U.setLevel, r + g + b > 0 ? top : 0]]),
    );
  }
}
