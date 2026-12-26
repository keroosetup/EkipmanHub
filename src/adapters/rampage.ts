import type { LightingState, MouseClient, MouseState, Peripheral } from "../core/types";
import { pick } from "./openmouse";
import type { DriverModule, Session } from "./registry";

/*
 * Rampage mouse'ları (Instant Microelectronics yongaları, 30fa).
 * SMX-R47: ferdioz61/smx-r47-studio (MIT, © 2026 Ferdi Özyüksel). Blink: Livicianaa/rampage-blink-driver (MIT, © 2026 Liviciana).
 * Yalnızca o projelerin gerçek mouse'ta doğruladığı ayarlar var. Lisans metinleri: THIRD_PARTY.md
 */
const RID = 7, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Mouse'un kimliğini tutan ilk 8 bayta ve tablonun dışına hiçbir koşulda yazılmaz. */
const WRITABLE: Record<number, readonly number[]> = { 0x1040: [0x18, 0x20, 0x28, 0x30], 0x1440: [0x08] };

export class InstantMemory {
  constructor(readonly dev: HIDDevice) {}
  private send(...b: number[]) { return this.dev.sendFeatureReport(RID, new Uint8Array([0x18, ...b])); }
  async read(addr: number): Promise<number[]> {
    const out: number[] = [];
    // Blink okumadan önce bloğu hazırlamayı ister; R47 yalnızca okuma komutu alır.
    if (this.dev.productId === 0x1440) { for (let i = 0; i < 8; i++) await this.send(3, i, addr, 0, 0, 7); await wait(2); await this.send(0, 0, addr, 0, 0, 0); }
    for (let i = 0; i < 8; i++) {
      await this.send(5, i, addr, 0, 0, 7); await wait(2);
      const v = await this.dev.receiveFeatureReport(RID), b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength), value = b.length === 8 || b.length === 32 ? (b[0] === RID ? b[1] : undefined) : b[0];
      if (value == null) throw new Error("Mouse beklenen yanıtı vermedi.");
      out.push(value);
    }
    await wait(2); await this.send(0, 0, 0, 0, 0, 0);
    return out;
  }
  private async put(addr: number, data: readonly number[]) {
    if (!WRITABLE[this.dev.productId]?.includes(addr) || data.length !== 8 || data.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) throw new Error("Bu alana yazılmaz.");
    for (const [i, v] of data.entries()) { await this.send(3, i, addr, 0, v, 7); await wait(2); }
    await wait(4); await this.send(9, 0, addr, 0, 0, 7); await wait(2); await this.send(0, 0, addr, 0, 0, 0); await wait(8);
  }
  private async apply() { await this.send(0x10, 0, 0, 0, 0, 0); await wait(5); await this.send(0, 0, 0, 0, 0, 0); await wait(50); }
  /** Değişen blokları yazar, geri okuyup karşılaştırır; tutmazsa eski hâline döndürür. */
  async write(blocks: readonly { addr: number; old: readonly number[]; next: readonly number[] }[]) {
    const changed = blocks.filter((b) => b.old.join() !== b.next.join()); if (!changed.length) return;
    try {
      for (const b of changed) await this.put(b.addr, b.next);
      await this.apply();
      for (const b of changed) if ((await this.read(b.addr)).join() !== b.next.join()) throw new Error("Mouse ayarı kabul etmedi, eski ayar geri yüklendi.");
    } catch (e) {
      try { for (const b of changed) await this.put(b.addr, b.old); await this.apply(); } catch { /* bağlantı koptuysa asıl hata bildirilir */ }
      throw e;
    }
  }
}

export const R47_FX = ["DPI rengi nefes", "Renkli nefes", "Sabit", "Akan ışık", "Tek renk akış", "Kuyruklu yıldız", "Neon", "Ambiyans", "Yanıp sönme", "Yıldız yolu", "Dalga", "Coşku", "Basınca yanan", "Kapalı"] as const;
const OFF = 13, ONE_COLOR = [0, 2, 4], hex2 = (n: number) => n.toString(16).padStart(2, "0");
export function r47Light(b18: readonly number[], b20: readonly number[], b30: readonly number[]): LightingState {
  const c = b18[4]!, mode = (c & 7) === 7 ? OFF : c & 8 ? 12 : ((c >> 4) & 7) | (b30[3]! & 0x80 ? 8 : 0);
  return { modes: R47_FX, mode: R47_FX[mode] ?? null, color: `#${[0, 1, 2].map((i) => hex2(255 - b20[i]!)).join("")}`, speed: (c & 7) === 7 ? 2 : Math.min(5, c & 7), speeds: [0, 1, 2, 3, 4, 5], colorModes: ONE_COLOR.map((i) => R47_FX[i]!), speedModes: R47_FX.filter((_, i) => i !== 2 && i !== OFF) };
}
export function r47Encode(l: LightingState, now: { b18: number[]; b20: number[]; b28: number[]; b30: number[] }) {
  const mode = R47_FX.indexOf(l.mode as (typeof R47_FX)[number]), speed = l.speed ?? 2;
  if (mode < 0 || !Number.isInteger(speed) || speed < 0 || speed > 5 || !/^#[0-9a-f]{6}$/i.test(l.color ?? "")) throw new Error("Bu ışık ayarı geçersiz.");
  const b18 = [...now.b18], b30 = [...now.b30], hi = mode & 8 ? 0x80 : 0;
  b18[4] = mode === OFF ? (b18[4]! & 0x70) | 0x87 : mode === 12 ? 0x98 | speed : 0x80 | ((mode & 7) << 4) | speed;
  if (mode !== OFF) b30[3] = (b30[3]! & 0x7f) | (mode === 12 ? 0 : hi);
  // Renk altı DPI kademesinde de ters çevrilmiş 8 bit RGB olarak durur. Yalnızca renk değiştiyse yazılır.
  const all = [...now.b20, ...now.b28, ...b30.slice(0, 2)];
  if (ONE_COLOR.includes(mode) && r47Light(now.b18, now.b20, now.b30).color!.toLowerCase() !== l.color!.toLowerCase()) for (let i = 0; i < 18; i++) all[i] = 255 - parseInt(l.color!.slice(1 + (i % 3) * 2, 3 + (i % 3) * 2), 16);
  return { b18, b20: all.slice(0, 8), b28: all.slice(8, 16), b30: [...all.slice(16, 18), ...b30.slice(2)] };
}
export function createR47(dev: HIDDevice): MouseClient {
  const mem = new InstantMemory(dev), get = async () => ({ b18: await mem.read(0x18), b20: await mem.read(0x20), b28: await mem.read(0x28), b30: await mem.read(0x30) });
  return {
    open: async () => { if (!dev.opened) await dev.open(); }, close: async () => { if (dev.opened) await dev.close(); },
    readStatus: async (): Promise<MouseState> => {
      const id = await mem.read(0); if (id[0] !== 0x5a || id[2] !== 0xa5) throw new Error("Bu mouse bilinen Rampage düzenini kullanmıyor.");
      const n = await get();
      return { name: "Rampage SMX-R47 X-JAMMER", firmware: [], online: true, connection: "Wired", batteryPercent: null, charging: null, dpi: 0, pollingRateHz: 125, pollingRates: [], lod: null, lods: [], lighting: r47Light(n.b18, n.b20, n.b30) };
    },
    setLighting: async (l) => { const n = await get(), x = r47Encode(l, n); await mem.write([[0x18, n.b18, x.b18], [0x20, n.b20, x.b20], [0x28, n.b28, x.b28], [0x30, n.b30, x.b30]].map(([addr, old, next]) => ({ addr: addr as number, old: old as number[], next: next as number[] }))); },
  };
}

/* Blink tuşları: fiziksel testle doğrulanan beş yuva ve altı görev. */
const SLOTS = ["Left", "Middle", "Right", "Back", "Forward"], ACTIONS: Record<number, string> = { 0x21: "Left Click", 0x22: "Middle Click", 0x23: "Right Click", 0x24: "Back Click", 0x25: "Forward Click", 0x26: "DPI Loop" };
export function withBlinkButtons(base: MouseClient, dev: HIDDevice): MouseClient {
  const mem = new InstantMemory(dev);
  return { ...base,
    readStatus: async () => {
      const s = await base.readStatus(), id = await mem.read(0), map = await mem.read(8);
      // Tuş tablosu yalnızca birinci profilde ve bilinen görevlerde açılır; makro atanmış tuş ezilmesin.
      const known = id[0] === 0x5a && id[2] === 0xa5 && (id[1]! >> 5 & 3) === 0 && map.slice(0, 5).every((v) => v in ACTIONS);
      return { ...s, name: "Rampage Blink", ...(known ? { buttons: Object.fromEntries(SLOTS.map((n, i) => [n, ACTIONS[map[i]!]!])), buttonOptions: Object.values(ACTIONS) } : {}) };
    },
    setButton: async (b, a) => {
      const slot = SLOTS.indexOf(b), code = Number(Object.keys(ACTIONS).find((k) => ACTIONS[Number(k)] === a)); if (slot < 0 || !code) throw new Error("Bu tuşa bu görev atanamaz.");
      const old = await mem.read(8), next = [...old]; next[slot] = code; await mem.write([{ addr: 8, old, next }]);
    },
  };
}

const control = (h: HIDDevice, pid: number) => h.vendorId === 0x30fa && h.productId === pid && h.collections.some((c) => c.usagePage === 0xff01 && c.usage === 1);
export const rampage: DriverModule = {
  id: "rampage", level: "exact", brandIds: ["rampage"],
  open: async (d: Peripheral, hid): Promise<Session | null> => {
    // Aynı numaraları başka markalar da kullanır: model adı ya da kullanıcının seçtiği marka uymalı.
    const r47 = hid.find((h) => control(h, 0x1040) && /r ?47/i.test(h.productName)); if (r47) return { kind: "mouse", client: createR47(r47) };
    const blink = hid.find((h) => control(h, 0x1440));
    if (blink && (d.brandId === "rampage" || /blink/i.test(d.name))) { const s = pick([blink], "mouse"); if (s?.kind === "mouse") return { kind: "mouse", client: withBlinkButtons(s.client, blink) }; }
    return null;
  },
};
