import { weBuildCmdPayload } from "../node_modules/@openmouse/protocol/dist/endgame-gear/wireless.js";
import { atkPackDpiStage, atkPackDpiStageForSensor } from "../node_modules/@openmouse/protocol/dist/atk/index.js";

/*
 * Sanal mouse: ATK / VXE / VGN mouse'larının (COMPX) konuştuğu paket dilini anlayan küçük bir bellenim.
 * Ayarlar "flash" belleğinde durur; takıp çıkarınca kalır. Gerçek mouse gibi bozuk paketi yok sayar.
 */
const pair = (v: number): number[] => [v & 0xff, (0x55 - v) & 0xff];
export class SanalMouse {
  readonly flash = new Uint8Array(0x2000);
  yazma = 0;
  profil = 0;
  bozuk = 0;
  constructor(readonly kimlik: { vid: number; pid: number; ad: string; sayfalar: [number, number][]; cid: [number, number]; sensor?: string | null }) {
    const put = (at: number, bytes: ArrayLike<number>): void => this.flash.set(Array.from(bytes), at);
    for (let i = 0; i < 0x2000; i += 2) put(i, pair(0));
    put(0, [...pair(1), ...pair(4), ...pair(1)]);
    put(10, pair(1));
    for (const base of [0x0c, 0x1b00]) [400, 800, 1600, 3200, 6400, 12800, 800, 800].forEach((dpi, i) => put(base + i * (kimlik.sensor?.startsWith("PAW3955") ? 6 : 4), (kimlik.sensor && atkPackDpiStageForSensor(kimlik.sensor as never, dpi, dpi)) || atkPackDpiStage(dpi, dpi)));
    put(0xa9, [...pair(4), ...pair(1), ...pair(6), ...pair(0), ...pair(0)]);
    put(0x4c, [...pair(1), ...pair(0x80), ...pair(3), ...pair(1)]);
  }
  /** Mouse'u takar: her takışta yeni bir USB cihazı, aynı bellek. */
  tak(): HIDDevice {
    const duyan = new Set<(e: HIDInputReportEvent) => void>();
    const rep = (reportId: number) => ({ reportId, items: [{ reportSize: 8, reportCount: 16 }] });
    const dev = {
      vendorId: this.kimlik.vid,
      productId: this.kimlik.pid,
      productName: this.kimlik.ad,
      opened: false,
      collections: [...this.kimlik.sayfalar, [0xff02, 2] as const].map(([usagePage, usage]) => ({ usagePage, usage, inputReports: [rep(8)], outputReports: [rep(8)], featureReports: [], children: [] })),
      open: async () => void (dev.opened = true),
      close: async () => void (dev.opened = false),
      addEventListener: (_: string, f: (e: HIDInputReportEvent) => void) => void duyan.add(f),
      removeEventListener: (_: string, f: (e: HIDInputReportEvent) => void) => void duyan.delete(f),
      sendReport: async (id: number, data: BufferSource) => {
        if (!dev.opened) throw new Error("Cihaz kapalı");
        const yanit = this.isle(id, new Uint8Array(ArrayBuffer.isView(data) ? data.buffer : data));
        if (yanit) setTimeout(() => duyan.forEach((f) => f({ device: dev, reportId: 8, data: new DataView(new Uint8Array(yanit).buffer) } as unknown as HIDInputReportEvent)), 0);
      },
    };
    return dev as unknown as HIDDevice;
  }
  private isle(id: number, p: Uint8Array): Uint8Array | null {
    const dogru = id === 8 && p.length === 16 && [...p].reduce((a, b) => a + b, 8) % 256 === 0x55;
    if (!dogru) {
      this.bozuk++;
      return null;
    }
    const at = ((p[2] ?? 0) << 8) | (p[3] ?? 0);
    const n = p[4] ?? 0;
    const cevap = (veri: number[]): Uint8Array => new Uint8Array(weBuildCmdPayload(p[0]!, [0, p[2]!, p[3]!, veri.length, ...veri]));
    switch (p[0]) {
      case 0x07: // yaz
        this.yazma++;
        this.flash.set(p.slice(5, 5 + n), at);
        return p;
      case 0x08: // oku
        return cevap([...this.flash.slice(at, at + n)]);
      case 0x04: // pil: yüzde, şarj, mV
        return cevap([76, 0, 0x0f, 0xa0]);
      case 0x10:
        return cevap([...this.kimlik.cid]);
      case 0x12:
        return cevap([1, 0x23]);
      case 0x0e: // etkin profil
        return cevap([this.profil]);
      case 0x0f:
        this.profil = p[5] ?? 0;
        return p;
      default:
        return cevap([1, 0, 0, 0]);
    }
  }
}
