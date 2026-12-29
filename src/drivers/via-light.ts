import { fromHueSat, toHueSat } from "../shared/colors";
import type { Light } from "../shared/types";
import { percentOf, type Library } from "./library";
import { noLightMode, type LightBridge } from "./light-bridges";
import type { ModeLimit } from "./mode-limit";

/*
 * VIA: aynı ortak protokolü konuşan bütün klavyeler. Kanal 3 rgb_matrix, 2 rgblight, 1 tek renk arka ışık;
 * değerler 1 parlaklık, 2 efekt, 3 hız, 4 renk (ton, doygunluk).
 */
export interface ViaChannel {
  channel: number;
  /** Protokoldeki en büyük efekt numarası. */
  effects: number;
}
export const VIA_CHANNELS: readonly ViaChannel[] = [
  { channel: 3, effects: 44 },
  { channel: 2, effects: 36 },
  { channel: 1, effects: 1 },
];
/** Işık komutları VIA'nın bu sürümüyle geldi. */
export const VIA_LIGHT = 11;
/** Klavye "bu komutu tanımıyorum" dedi: bağlantı sağlamdır, yalnızca o özellik yoktur. */
export const viaUnhandled = (e: unknown): boolean => e instanceof Error && e.name === "ViaUnhandledError";
const ID = { brightness: 1, effect: 2, speed: 3, color: 4 } as const;

export async function viaLight(lib: Library, { channel, effects }: ViaChannel, limit?: ModeLimit): Promise<LightBridge> {
  const get = async (id: number, length = 1): Promise<number[]> => [...(await lib.call<Iterable<number>>("readCustomValue", [channel, id], length))];
  const first = async (id: number): Promise<number> => (await get(id))[0] ?? 0;
  const single = channel === 1;
  const now = { brightness: await first(ID.brightness), effect: await first(ID.effect), speed: null as number | null, hue: null as [number, number] | null };
  if (!single) {
    now.speed = await first(ID.speed);
    const [hue, sat] = await get(ID.color, 2);
    now.hue = [hue ?? 0, sat ?? 0];
  }
  const count = Math.max(Math.min(effects, limit?.get() ?? effects), now.effect);
  const nameOf = (i: number): string => (i === 0 ? "Kapalı" : single ? "Açık" : `Mod ${i}`);
  const modes = Array.from({ length: count + 1 }, (_, i) => nameOf(i));
  const level = (): number => percentOf(now.brightness, 255);
  const state: Light = {
    modes,
    mode: nameOf(now.effect),
    brightness: level(),
    color: now.hue && fromHueSat(...now.hue),
    speed: now.speed,
    ...(now.speed != null ? { speedMax: 255 } : {}),
    colorTolerance: 8,
    hueOnly: true,
  };

  const send = (id: number, values: number[]): Promise<unknown> => lib.call("setCustomValue", [channel, id], values, false);
  const setEffect = async (wanted: number): Promise<number> => (await lib.call<ArrayLike<number>>("setCustomValue", [channel, ID.effect], [wanted]))[0] ?? wanted;
  const changeEffect = async (wanted: number): Promise<void> => {
    now.effect = await setEffect(wanted);
    // Olmayan mod istenince klavye son moduna düşer. Yazmayı hiç dinlemeyen klavyeyle karışmasın diye bir alttaki mod denenip sınır doğrulanır.
    const top = now.effect;
    if (top <= 1 || top >= wanted) return;
    const listens = (await setEffect(top - 1)) === top - 1;
    now.effect = await setEffect(wanted);
    if (listens && now.effect === top) limit?.set(top);
  };
  return {
    state,
    // Klavyede şu an ne varsa ondan farklı olan gönderilir: renk sürüklenirken her adım tek kısa komuttur.
    async write(l) {
      const effect = modes.indexOf(l.mode ?? "");
      if (effect < 0) throw noLightMode();
      if (effect !== now.effect) await changeEffect(effect);
      if (!effect) return;
      if (l.brightness != null && l.brightness !== level()) {
        const value = Math.round((l.brightness / 100) * 255);
        await send(ID.brightness, [value]);
        now.brightness = value;
      }
      if (l.speed != null && now.speed != null && l.speed !== now.speed) {
        await send(ID.speed, [l.speed]);
        now.speed = l.speed;
      }
      if (now.hue && l.color && l.color.toLowerCase() !== fromHueSat(...now.hue)) {
        const value = toHueSat(l.color);
        if (value[0] !== now.hue[0] || value[1] !== now.hue[1]) {
          await send(ID.color, value);
          now.hue = value;
        }
      }
    },
    save: async () => {
      await lib.call("saveCustomChannel", channel);
    },
  };
}
