import { toRgb, type Rgb } from "../shared/colors";
import { pause } from "../shared/errors";

/*
 * AsiaHorse Umbra ARGB/PWM hub (USB 1a86:fe05). Komutlar gerçek hub'da doğrulanmış açık kaynak belgelerden alındı:
 * glassknug/umbra-control ve LuxDev372/asiahorse-umbra-linux (MIT), maihcx'in protokol çalışması. Ayrıntı: THIRD_PARTY.md.
 * Yalnızca aşağıdaki komutlar gönderilir. Kalıcı belleğe yazan, sıfırlayan ve ne yaptığı doğrulanmamış komutlar bilerek yoktur.
 */
const STATUS = [0x00];
const TOPOLOGY = [0x01, 0xff];
/** Işığı program yönetsin. Hub bu komutla USB'den kısa süre düşüp geri gelir. */
const SOFTWARE_LIGHT = [0xfd, 0x01];
const FAN_BOARD = [0x08, 0x00];
const FAN_SOFTWARE = [0x08, 0x01];
const FAN_SPEED = 0xfb;

const SIZE = 64;
const PER_PACKET = 20;
export const PORTS = 10;
const RECORDS = 6;
const RECORD = 5;
const ANSWER = 500;
const BACK = 10_000;
/** Daha yavaşı istenmez: fan durabilir. */
export const MIN_FAN = 30;
/** Hub'ın kaldırdığı kanıtlanmış yazma hızı, saniyede paket. */
const WRITES = 330;

export const isUmbra = (d: Pick<HIDDevice, "vendorId" | "productId" | "collections">): boolean => d.vendorId === 0x1a86 && d.productId === 0xfe05 && d.collections.some((c) => c.usagePage === 0xff00);

function seal(bytes: readonly number[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(SIZE);
  out.set([...bytes, bytes.reduce((sum, b) => (sum + b) & 255, 0)]);
  return out;
}
export const command = (body: readonly number[]): Uint8Array<ArrayBuffer> => seal([0x52, 0x42, body.length + 5, 0, ...body]);
/** Paketlerin numarası 1'den başlar: 0 gönderilirse hub USB'den düşer. */
export function packets(colors: readonly Rgb[]): Uint8Array<ArrayBuffer>[] {
  const count = Math.ceil(colors.length / PER_PACKET);
  return Array.from({ length: count }, (_, i) => seal([0x88, count, i + 1, ...Array.from({ length: PER_PACKET }, (_x, n) => colors[i * PER_PACKET + n] ?? [0, 0, 0]).flat()]));
}

export type Effect = "still" | "breathe" | "rainbow" | "cycle" | "chase" | "off";
export interface PortLight {
  effect: Effect;
  color: string;
  brightness: number;
  /** Yüzde; 50 olağan hız. */
  speed: number;
  reverse: boolean;
}
export const PLAIN_LIGHT: PortLight = { effect: "still", color: "#ffffff", brightness: 70, speed: 50, reverse: false };
export const moves = (l: PortLight): boolean => l.effect !== "still" && l.effect !== "off";
function hue(turn: number): Rgb {
  const h = (((turn % 1) + 1) % 1) * 6;
  const wave = (shift: number): number => 255 * Math.min(1, Math.max(0, Math.abs(((h + shift) % 6) - 3) - 1));
  return [wave(0), wave(4), wave(2)];
}
/** Bir portun ışıkları; efektler her portta kendi uzunluğunda döner. */
export function portColors(l: PortLight, leds: number, ms: number): Rgb[] {
  const phase = ((ms / 4000) * l.speed) / 50;
  const level = l.effect === "off" ? 0 : l.brightness / 100;
  return Array.from({ length: leds }, (_, n) => {
    const led = l.reverse ? leds - 1 - n : n;
    let gain = level;
    let rgb = toRgb(l.color);
    if (l.effect === "breathe") gain *= (1 + Math.cos(phase * 2 * Math.PI)) / 2;
    else if (l.effect === "cycle") rgb = hue(phase);
    else if (l.effect === "rainbow") rgb = hue(led / leds - phase);
    else if (l.effect === "chase") gain *= Math.max(0, 1 - ((((phase * leds - led) % leds) + leds) % leds) / Math.max(1, leds / 4));
    return [Math.round(rgb[0] * gain), Math.round(rgb[1] * gain), Math.round(rgb[2] * gain)];
  });
}
/** Bütün portların ışıkları, port sırasıyla arka arkaya. */
export const frameOf = (lights: readonly PortLight[], leds: readonly number[], ms: number): Rgb[] => leds.flatMap((n, i) => portColors(lights[i] ?? { ...PLAIN_LIGHT, effect: "off" }, n, ms));
/** İki kare arasında beklenecek süre: çok ışık varsa hub'a yetişebileceği kadar. */
export const frameTime = (leds: readonly number[]): number => Math.max(50, Math.ceil((Math.ceil(leds.reduce((a, b) => a + b, 0) / PER_PACKET) * 1000) / WRITES));

export class UmbraHub {
  private constructor(
    private device: HIDDevice,
    readonly leds: readonly number[],
  ) {}
  has(list: readonly HIDDevice[]): boolean {
    return this.device.opened && list.includes(this.device);
  }
  /** Yalnızca okur: hub cevap veriyor mu, hangi portta kaç ışık var? */
  static async open(device: HIDDevice): Promise<UmbraHub | null> {
    if (!device.opened) await device.open();
    if (!(await UmbraHub.ask(device, STATUS))) return null;
    const answer = await UmbraHub.ask(device, TOPOLOGY);
    if (!answer || answer.byteLength < RECORDS + PORTS * RECORD) return null;
    const leds = Array.from({ length: PORTS }, () => 0);
    for (let i = 0; i < PORTS; i++) {
      const at = RECORDS + i * RECORD;
      const port = answer.getUint8(at + 3);
      if (port < PORTS) leds[port] = answer.getUint8(at);
    }
    return new UmbraHub(device, leds);
  }
  private static ask(device: HIDDevice, body: readonly number[]): Promise<DataView | null> {
    return new Promise((resolve, reject) => {
      const end = (view: DataView | null): void => {
        clearTimeout(timer);
        device.removeEventListener("inputreport", hear);
        resolve(view);
      };
      const hear = (e: HIDInputReportEvent): void => {
        const { data } = e;
        // Cevap sorulan komutu geri söyler; durum sorusunda yalnızca başlık yeter.
        if (data.byteLength > 5 && data.getUint8(0) === 0x52 && data.getUint8(1) === 0x42 && (body.length < 2 || body.every((b, i) => data.getUint8(4 + i) === b))) end(data);
      };
      const timer = setTimeout(() => end(null), ANSWER);
      device.addEventListener("inputreport", hear);
      device.sendReport(0, command(body)).catch((e: unknown) => {
        end(null);
        reject(e instanceof Error ? e : new Error(String(e)));
      });
    });
  }
  private send = (body: readonly number[]): Promise<void> => this.device.sendReport(0, command(body));
  /** Işığı programa alır ve hub geri gelene kadar bekler. find: o an takılı hub. */
  async takeLight(find: () => Promise<HIDDevice | undefined>): Promise<void> {
    await this.send(SOFTWARE_LIGHT);
    await this.device.close().catch(() => undefined);
    await pause(ANSWER);
    for (const end = Date.now() + BACK; Date.now() < end; await pause(400)) {
      try {
        const device = await find();
        if (!device) continue;
        if (!device.opened) await device.open();
        // Eski bağlantı bir süre daha görünebilir: cevap vermeden boyanmaz.
        if (await UmbraHub.ask(device, STATUS)) {
          this.device = device;
          return;
        }
        await device.close();
      } catch {
        // Hub henüz geri gelmedi.
      }
    }
    throw new Error("Umbra hub geri gelmedi");
  }
  async paint(colors: readonly Rgb[]): Promise<void> {
    for (const p of packets(colors)) await this.device.sendReport(0, p);
  }
  /** percent: bütün fanlar için ortak hız; null: hızı anakart yönetir. claim: yönetim ilk kez alınıyor. */
  async fans(percent: number | null, claim: boolean): Promise<void> {
    if (percent === null) return this.send(FAN_BOARD);
    if (claim) {
      // Yönetim el değiştirirken fanlar yavaş kalmasın.
      await this.send([FAN_SPEED, 100]);
      await this.send(FAN_SOFTWARE);
    }
    return this.send([FAN_SPEED, Math.round(Math.min(100, Math.max(MIN_FAN, percent)))]);
  }
}
