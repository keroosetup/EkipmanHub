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

export const EFFECTS = ["still", "rainbow", "gradient", "breathe", "breatheRainbow", "cycle", "chase", "runway", "tile", "fade", "scan", "brick", "disco", "pulse", "flash", "off"] as const;
export type Effect = (typeof EFFECTS)[number];
/** Kullanıcının rengini kullanan efektler; ötekiler kendi renklerini üretir. */
export const colored = (e: Effect): boolean => !["rainbow", "gradient", "breatheRainbow", "cycle", "disco", "off"].includes(e);
/** Yönü olan efektler. */
export const directed = (e: Effect): boolean => ["rainbow", "gradient", "chase", "runway", "tile", "brick"].includes(e);
/** sync: bütün portlar aynı; ports: her port ayrı; merge: bütün portlar tek bir uzun şerit gibi. */
export const MODES = ["sync", "ports", "merge"] as const;
export type Mode = (typeof MODES)[number];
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
/** Aynı sayılar için hep aynı 0-1 arası değer: rastgele görünen efektler ekranda ve fanda aynı olur. */
function chance(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
const wrap = (n: number): number => ((n % 1) + 1) % 1;
/** Bir ışığın efektteki parlaklığı (0-1). at: ışığın şeritteki yeri (0-1), t: geçen tur sayısı. */
function gainOf(effect: Effect, at: number, led: number, leds: number, t: number): number {
  const turn = wrap(t);
  switch (effect) {
    case "breathe":
    case "breatheRainbow":
      return (1 + Math.cos(t * 2 * Math.PI)) / 2;
    case "chase":
      return Math.max(0, 1 - wrap(t - at) * 4);
    case "runway":
      return wrap(at * 3 - t) < 0.5 ? 1 : 0.06;
    case "tile":
      // Renk önce parça parça dolar, sonra aynı sırayla söner.
      return turn < 0.5 === Math.floor(at * 6) < Math.ceil((turn % 0.5) * 12) ? 1 : 0.04;
    case "fade":
      return (1 - wrap(t * 1.5 + chance(led, 1))) ** 2;
    case "scan": {
      const head = turn < 0.5 ? turn * 2 : 2 - turn * 2;
      return Math.max(0, 1 - Math.abs(at - head) * 6);
    }
    case "brick": {
      // Parçalar uçtan gelip sonda üst üste dizilir; şerit dolunca baştan başlar.
      const count = 6;
      const step = turn * count;
      const stacked = Math.floor(step);
      const slot = Math.min(count - 1, Math.floor((led / leds) * count));
      if (slot >= count - stacked) return 1;
      return slot === Math.floor((step - stacked) * (count - stacked)) ? 1 : 0.04;
    }
    case "pulse": {
      // Kalp atışı: art arda iki vuruş, sonra dinlenme.
      const beat = wrap(t * 2);
      return Math.max(0.05, Math.exp(-(((beat - 0.12) / 0.06) ** 2)), 0.7 * Math.exp(-(((beat - 0.34) / 0.07) ** 2)));
    }
    case "flash":
      // En hızlısında bile saniyede 2 kez yanar: daha hızlısı ışığa duyarlı kişiler için tehlikelidir.
      return wrap(t * 2) < 0.35 ? 1 : 0;
    case "off":
      return 0;
    default:
      return 1;
  }
}
function tint(effect: Effect, at: number, led: number, t: number, color: Rgb): Rgb {
  if (effect === "rainbow") return hue(at - t);
  if (effect === "gradient") return hue(at * 0.25 - t / 2);
  if (effect === "cycle") return hue(t);
  // Nefes en karanlıkken renk değişir.
  if (effect === "breatheRainbow") return hue(Math.floor(t + 0.5) * 0.15);
  if (effect === "disco") return hue(chance(Math.floor(led / 2), Math.floor(t * 2 + chance(Math.floor(led / 2), 7))));
  return color;
}
/** Bir şeridin ışıkları; efekt şeridin kendi uzunluğunda döner. */
export function portColors(l: PortLight, leds: number, ms: number): Rgb[] {
  const t = ((ms / 4000) * l.speed) / 50;
  const color = toRgb(l.color);
  const back = l.reverse && directed(l.effect);
  return Array.from({ length: leds }, (_, n) => {
    const led = back ? leds - 1 - n : n;
    const gain = (gainOf(l.effect, led / leds, led, leds, t) * l.brightness) / 100;
    const [r, g, b] = tint(l.effect, led / leds, led, t, color);
    return [Math.round(r * gain), Math.round(g * gain), Math.round(b * gain)];
  });
}
/** Kullanıcının bütün ışık seçimi. mode null iken hiçbir şeye dokunulmaz. */
export interface LightPlan {
  on: boolean;
  mode: Mode | null;
  sync: PortLight;
  merge: PortLight;
  ports: readonly PortLight[];
}
const DARK: PortLight = { ...PLAIN_LIGHT, effect: "off" };
/** Seçime göre her portun ışıkları. */
export function planColors(plan: LightPlan, leds: readonly number[], ms: number): Rgb[][] {
  if (!plan.on) return leds.map((n) => portColors(DARK, n, ms));
  if (plan.mode !== "merge") return leds.map((n, i) => portColors(plan.mode === "sync" ? plan.sync : (plan.ports[i] ?? DARK), n, ms));
  const strip = portColors(plan.merge, leds.reduce((a, b) => a + b, 0), ms);
  let from = 0;
  return leds.map((n) => strip.slice(from, (from += n)));
}
/** Seçimde hareket var mı? Yoksa birkaç kare yeter. */
export const planMoves = (p: LightPlan): boolean => p.on && (p.mode === "ports" ? p.ports.some(moves) : p.mode !== null && moves(p[p.mode]));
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
