import { ATK_KEYBOARDS } from "@openmouse/keyboard-protocol/atk";
import { toHex, toRgb } from "../shared/colors";
import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import type { Light } from "../shared/types";

/* ATK aydınlatma modları; numaralar ve hangi modun renk/hız aldığı OpenATK (MIT) projesinden. */
interface AtkEffect {
  id: number;
  name: string;
  color: boolean;
  speed: boolean;
}
const effect = (id: number, name: string, has = ""): AtkEffect => ({ id, name, color: has.includes("c"), speed: has.includes("s") });
export const ATK_EFFECTS: readonly AtkEffect[] = [
  effect(0, "Kapalı"), effect(1, "Özel"), effect(2, "Tek renk sabit", "c"), effect(3, "Odak", "c"), effect(4, "Dikey gökkuşağı", "c"), effect(5, "Yatay gökkuşağı", "c"),
  effect(6, "Nefes alma", "cs"), effect(7, "Dalgalanan şerit", "cs"), effect(8, "Lazer", "cs"), effect(9, "Rüzgâr gülü", "cs"), effect(11, "Girdap", "cs"), effect(13, "Renk döngüsü", "s"),
  effect(14, "Akan ışık", "s"), effect(19, "Renkli girdap", "s"), effect(23, "Çift girdap", "s"), effect(25, "Yılbaşı", "s"), effect(26, "Renkli nefes", "cs"), effect(28, "Süzülen renkler", "cs"),
  effect(30, "Dijital yağmur"), effect(31, "Basınca yanan", "cs"), effect(36, "Artı", "cs"), effect(39, "Parmak dalgası", "cs"), effect(41, "Parmak gökkuşağı", "cs"),
];
export interface AtkLight {
  effect: number;
  speed: number;
  color: readonly [number, number, number];
  brightness: number;
  colorful: boolean;
}
export const atkState = (l: AtkLight): Light => ({
  modes: ATK_EFFECTS.map((f) => f.name),
  mode: ATK_EFFECTS.find((f) => f.id === l.effect)?.name ?? null,
  color: toHex(...l.color),
  brightness: Math.min(100, l.brightness),
  speed: l.speed,
  speedMax: 255,
  colorModes: ATK_EFFECTS.filter((f) => f.color).map((f) => f.name),
  speedModes: ATK_EFFECTS.filter((f) => f.speed).map((f) => f.name),
});
export function atkConfig(l: Light, now: AtkLight | null): AtkLight {
  const chosen = ATK_EFFECTS.find((f) => f.name === l.mode);
  if (!chosen || !now) throw new PlainError(tx("Bu ışık modu bilinmiyor."));
  const [r, g, b] = toRgb(l.color ?? "#ffffff");
  const color = [r, g, b] as const;
  // Renk seçildiyse "çok renkli" kapatılır, yoksa seçilen renk görünmez.
  const recolored = chosen.color && color.join() !== now.color.join();
  return { effect: chosen.id, speed: l.speed ?? now.speed, color, brightness: l.brightness ?? now.brightness, colorful: recolored ? false : now.colorful };
}

const RS7 = 0x1220;
const SIZE_68 = 0x119a;
/** Kataloğa henüz girmemiş ATK kimlikleri (OpenATK listesinden): aynı dizilimdeki bilinen modelin yerine geçer. */
const NEW_MODELS: Record<number, string> = {
  0x1318: "ATK RS7 Air Pikachu", 0x132c: "ATK RS7 V3", 0x132d: "ATK RS7 V3", 0x137a: "ATK RS7 V3", 0x119b: "YOGO 75 PRO", 0x119c: "YOGO 75", 0x11ff: "YOGO 75 PRO", 0x1200: "YOGO 75",
  0x1352: "RX75 Turbo", 0x1167: "ATK EDGE75", 0x10f9: "ATK EDGE75",
};
const flat = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function atkStandIn(h: HIDDevice): { id: number; name: string } | null {
  if (h.vendorId !== 0x373b || ATK_KEYBOARDS.some((k) => k.productId === h.productId)) return null;
  const name = NEW_MODELS[h.productId] ?? h.productName;
  const plain = flat(name);
  if (plain.includes("hex80")) return null;
  const twin = ATK_KEYBOARDS.find((k) => k.rows && plain.includes(flat(k.name).replace(/^(atk|madlions)/, "")));
  const id = twin?.productId ?? (/75|rs7/.test(plain) ? RS7 : plain.includes("68") ? SIZE_68 : null);
  return id ? { id, name: name || tx("ATK klavye") } : null;
}
/** Sürücünün tanıyacağı kimlikle konuşan ince sarmalayıcı; bütün işlemler gerçek aygıta gider. */
export function standIn(h: HIDDevice, productId: number): HIDDevice {
  const wrapped = new Map<unknown, (e: HIDInputReportEvent) => void>();
  const fake = {
    vendorId: h.vendorId,
    productId,
    productName: h.productName,
    get opened() {
      return h.opened;
    },
    collections: h.collections,
    open: () => h.open(),
    close: () => h.close(),
    sendReport: (id: number, data: BufferSource) => h.sendReport(id, data),
    sendFeatureReport: (id: number, data: BufferSource) => h.sendFeatureReport(id, data),
    receiveFeatureReport: (id: number) => h.receiveFeatureReport(id),
    addEventListener: (type: "inputreport", fn: (e: unknown) => void) => {
      const own = (e: HIDInputReportEvent): void => fn({ device: fake, reportId: e.reportId, data: e.data });
      wrapped.set(fn, own);
      h.addEventListener(type, own);
    },
    removeEventListener: (type: "inputreport", fn: unknown) => {
      const own = wrapped.get(fn);
      if (own) h.removeEventListener(type, own);
      wrapped.delete(fn);
    },
  };
  return fake as unknown as HIDDevice;
}
