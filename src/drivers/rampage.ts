import { toHex, toRgb, COLOR } from "../shared/colors";
import { PlainError, pause } from "../shared/errors";
import { tx } from "../shared/i18n";
import type { Light, MouseClient, MouseState } from "../shared/types";
import { pickSession } from "./openmouse";
import type { Driver } from "./session";

/*
 * Rampage mouse'ları (Instant Microelectronics yongaları, 30fa).
 * SMX-R47: ferdioz61/smx-r47-studio (MIT, © 2026 Ferdi Özyüksel). Blink: Livicianaa/rampage-blink-driver (MIT, © 2026 Liviciana).
 * Yalnızca o projelerin gerçek mouse'ta doğruladığı ayarlar var. Lisans metinleri: THIRD_PARTY.md
 */
const VENDOR = 0x30fa;
const R47 = 0x1040;
const BLINK = 0x1440;
const REPORT = 7;
/** Mouse'un kimliğini tutan ilk 8 bayta ve tablonun dışına hiçbir koşulda yazılmaz. */
const WRITABLE: Readonly<Record<number, readonly number[]>> = { [R47]: [0x18, 0x20, 0x28, 0x30], [BLINK]: [0x08] };
const BLOCK = 8;
type Block = readonly number[];
const byte = (b: Block, i: number): number => b[i] ?? 0;
const sameBlock = (a: Block, b: Block): boolean => a.join() === b.join();
const isByte = (v: number): boolean => Number.isInteger(v) && v >= 0 && v <= 255;

interface Change {
  addr: number;
  old: Block;
  next: Block;
}
export class InstantMemory {
  constructor(readonly device: HIDDevice) {}
  private send(...bytes: number[]): Promise<void> {
    return this.device.sendFeatureReport(REPORT, new Uint8Array([0x18, ...bytes]));
  }
  async read(addr: number): Promise<number[]> {
    // Blink okumadan önce bloğu hazırlamayı ister; R47 yalnızca okuma komutu alır.
    if (this.device.productId === BLINK) {
      for (let i = 0; i < BLOCK; i++) await this.send(3, i, addr, 0, 0, 7);
      await pause(2);
      await this.send(0, 0, addr, 0, 0, 0);
    }
    const out: number[] = [];
    for (let i = 0; i < BLOCK; i++) {
      await this.send(5, i, addr, 0, 0, 7);
      await pause(2);
      const view = await this.device.receiveFeatureReport(REPORT);
      const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
      // Windows'ta yanıtın başında rapor numarası da gelir.
      const withId = bytes.length === 8 || bytes.length === 32;
      const value = withId ? (bytes[0] === REPORT ? bytes[1] : undefined) : bytes[0];
      if (value === undefined) throw new PlainError(tx("Mouse beklenen yanıtı vermedi."));
      out.push(value);
    }
    await pause(2);
    await this.send(0, 0, 0, 0, 0, 0);
    return out;
  }
  private async put(addr: number, data: Block): Promise<void> {
    if (!WRITABLE[this.device.productId]?.includes(addr) || data.length !== BLOCK || !data.every(isByte)) throw new PlainError(tx("Bu alana yazılmaz."));
    for (const [i, value] of data.entries()) {
      await this.send(3, i, addr, 0, value, 7);
      await pause(2);
    }
    await pause(4);
    await this.send(9, 0, addr, 0, 0, 7);
    await pause(2);
    await this.send(0, 0, addr, 0, 0, 0);
    await pause(8);
  }
  private async apply(): Promise<void> {
    await this.send(0x10, 0, 0, 0, 0, 0);
    await pause(5);
    await this.send(0, 0, 0, 0, 0, 0);
    await pause(50);
  }
  /** Değişen blokları yazar, geri okuyup karşılaştırır; tutmazsa eski hâline döndürür. */
  async write(blocks: readonly Change[]): Promise<void> {
    const changed = blocks.filter((b) => !sameBlock(b.old, b.next));
    if (!changed.length) return;
    try {
      for (const b of changed) await this.put(b.addr, b.next);
      await this.apply();
      for (const b of changed) if (!sameBlock(await this.read(b.addr), b.next)) throw new PlainError(tx("Mouse ayarı kabul etmedi, eski ayar geri yüklendi."));
    } catch (e) {
      try {
        for (const b of changed) await this.put(b.addr, b.old);
        await this.apply();
      } catch {
        // Bağlantı koptuysa asıl hata bildirilir.
      }
      throw e;
    }
  }
}
const knownLayout = (id: Block): boolean => id[0] === 0x5a && id[2] === 0xa5;

/* ---- SMX-R47: ışık ---- */
export const R47_EFFECTS = [
  "DPI rengi nefes", "Renkli nefes", "Sabit", "Akan ışık", "Tek renk akış", "Kuyruklu yıldız", "Neon", "Ambiyans", "Yanıp sönme", "Yıldız yolu", "Dalga", "Coşku", "Basınca yanan", "Kapalı",
] as const;
const OFF = 13;
const REACTIVE = 12;
const FIXED = 2;
const ONE_COLOR: readonly number[] = [0, 2, 4];
const DEFAULT_SPEED = 2;
const SPEEDS = [0, 1, 2, 3, 4, 5];
export interface R47Blocks {
  b18: number[];
  b20: number[];
  b28: number[];
  b30: number[];
}
export function r47Light({ b18, b20, b30 }: Pick<R47Blocks, "b18" | "b20" | "b30">): Light {
  const c = byte(b18, 4);
  const off = (c & 7) === 7;
  const effect = off ? OFF : c & 8 ? REACTIVE : ((c >> 4) & 7) | (byte(b30, 3) & 0x80 ? 8 : 0);
  return {
    modes: R47_EFFECTS,
    mode: R47_EFFECTS[effect] ?? null,
    color: toHex(255 - byte(b20, 0), 255 - byte(b20, 1), 255 - byte(b20, 2)),
    speed: off ? DEFAULT_SPEED : Math.min(5, c & 7),
    speeds: SPEEDS,
    colorModes: R47_EFFECTS.filter((_, i) => ONE_COLOR.includes(i)),
    speedModes: R47_EFFECTS.filter((_, i) => i !== FIXED && i !== OFF),
  };
}
export function r47Encode(l: Light, now: R47Blocks): R47Blocks {
  const effect = R47_EFFECTS.findIndex((name) => name === l.mode);
  const speed = l.speed ?? DEFAULT_SPEED;
  const color = l.color ?? "";
  if (effect < 0 || !SPEEDS.includes(speed) || !COLOR.test(color)) throw new PlainError(tx("Bu ışık ayarı geçersiz."));
  const b18 = [...now.b18];
  const b30 = [...now.b30];
  if (effect === OFF) {
    b18[4] = (byte(b18, 4) & 0x70) | 0x87;
  } else {
    b18[4] = effect === REACTIVE ? 0x98 | speed : 0x80 | ((effect & 7) << 4) | speed;
    b30[3] = (byte(b30, 3) & 0x7f) | (effect !== REACTIVE && effect & 8 ? 0x80 : 0);
  }
  // Renk altı DPI kademesinde de ters çevrilmiş 8 bit RGB olarak durur. Yalnızca renk değiştiyse yazılır.
  const colors = [...now.b20, ...now.b28, ...b30.slice(0, 2)];
  if (ONE_COLOR.includes(effect) && r47Light(now).color?.toLowerCase() !== color.toLowerCase()) {
    const rgb = toRgb(color);
    for (let i = 0; i < 18; i++) colors[i] = 255 - (rgb[i % 3] ?? 0);
  }
  return { b18, b20: colors.slice(0, 8), b28: colors.slice(8, 16), b30: [...colors.slice(16, 18), ...b30.slice(2)] };
}
export function createR47(device: HIDDevice): MouseClient {
  const memory = new InstantMemory(device);
  const readBlocks = async (): Promise<R47Blocks> => ({ b18: await memory.read(0x18), b20: await memory.read(0x20), b28: await memory.read(0x28), b30: await memory.read(0x30) });
  return {
    open: async () => {
      if (!device.opened) await device.open();
    },
    close: async () => {
      if (device.opened) await device.close();
    },
    readStatus: async (): Promise<MouseState> => {
      if (!knownLayout(await memory.read(0))) throw new PlainError(tx("Bu mouse bilinen Rampage düzenini kullanmıyor."));
      return {
        name: "Rampage SMX-R47 X-JAMMER",
        firmware: [],
        online: true,
        connection: "Wired",
        batteryPercent: null,
        charging: null,
        dpi: 0,
        pollingRateHz: 125,
        pollingRates: [],
        lod: null,
        lods: [],
        lighting: r47Light(await readBlocks()),
      };
    },
    setLighting: async (l) => {
      const now = await readBlocks();
      const next = r47Encode(l, now);
      await memory.write([
        { addr: 0x18, old: now.b18, next: next.b18 },
        { addr: 0x20, old: now.b20, next: next.b20 },
        { addr: 0x28, old: now.b28, next: next.b28 },
        { addr: 0x30, old: now.b30, next: next.b30 },
      ]);
    },
  };
}

/* ---- Blink tuşları: fiziksel testle doğrulanan beş yuva ve altı görev ---- */
const SLOTS = ["Left", "Middle", "Right", "Back", "Forward"];
const ACTIONS = new Map([[0x21, "Left Click"], [0x22, "Middle Click"], [0x23, "Right Click"], [0x24, "Back Click"], [0x25, "Forward Click"], [0x26, "DPI Loop"]]);
const BUTTON_BLOCK = 8;
export function withBlinkButtons(base: MouseClient, device: HIDDevice): MouseClient {
  const memory = new InstantMemory(device);
  return {
    ...base,
    readStatus: async () => {
      const status = await base.readStatus();
      const id = await memory.read(0);
      const map = (await memory.read(BUTTON_BLOCK)).slice(0, SLOTS.length).map((v) => ACTIONS.get(v));
      // Tuş tablosu yalnızca birinci profilde ve bilinen görevlerde açılır; makro atanmış tuş ezilmesin.
      const firstProfile = ((byte(id, 1) >> 5) & 3) === 0;
      const known = knownLayout(id) && firstProfile && map.every((a) => a !== undefined);
      const buttons = known ? { buttons: Object.fromEntries(SLOTS.map((name, i) => [name, map[i] ?? ""])), buttonOptions: [...ACTIONS.values()] } : {};
      return { ...status, name: "Rampage Blink", ...buttons };
    },
    setButton: async (button, action) => {
      const slot = SLOTS.indexOf(button);
      const code = [...ACTIONS].find(([, name]) => name === action)?.[0];
      if (slot < 0 || code === undefined) throw new PlainError(tx("Bu tuşa bu görev atanamaz."));
      const old = await memory.read(BUTTON_BLOCK);
      const next = [...old];
      next[slot] = code;
      await memory.write([{ addr: BUTTON_BLOCK, old, next }]);
    },
  };
}

const control = (h: HIDDevice, productId: number): boolean => h.vendorId === VENDOR && h.productId === productId && h.collections.some((c) => c.usagePage === 0xff01 && c.usage === 1);
export const rampage: Driver = {
  id: "rampage",
  open: async (d, hid) => {
    // Aynı numaraları başka markalar da kullanır: model adı ya da kullanıcının seçtiği marka uymalı.
    const r47 = hid.find((h) => control(h, R47) && /r ?47/i.test(h.productName));
    if (r47) return { kind: "mouse", client: createR47(r47) };
    const blink = hid.find((h) => control(h, BLINK));
    if (!blink || (d.brandId !== "rampage" && !/blink/i.test(d.name))) return null;
    const session = pickSession([blink], "mouse");
    return session?.kind === "mouse" ? { kind: "mouse", client: withBlinkButtons(session.client, blink) } : null;
  },
};
