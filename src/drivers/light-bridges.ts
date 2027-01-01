import type { KeyboardStatus } from "@openmouse/keyboard-protocol/drivers";
import { MCHOSE_ACE68_EFFECTS } from "@openmouse/keyboard-protocol/mchose";
import { toHex, toRgb, type Rgb } from "../shared/colors";
import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import type { Light } from "../shared/types";
import { percentOf, type Library } from "./library";
import { effectNames, type Effect } from "./light-names";

export interface LightBridge {
  state: Light;
  write(l: Light): Promise<void>;
  /** Ayarı klavyenin kalıcı belleğine yazar. */
  save?(): Promise<void>;
}
export const noLightMode = (): PlainError => new PlainError(tx("Bu klavyede böyle bir ışık modu yok."));

interface Lamp {
  effects: readonly Effect[];
  effect: number;
  color: string;
  brightness: number;
  maxBrightness: number;
  speed: number;
  maxSpeed: number;
  /** Rengi / hızı olan efektlerin numaraları; verilmezse kapalı ve özel dışındaki hepsi. */
  colorEffects?: readonly number[];
  speedEffects?: readonly number[];
}
interface LampWrite {
  effect: number;
  rgb: Rgb;
  brightness: number;
  speed: number;
  /** Kullanıcı yeni bir renk seçti: "çok renkli" kapatılmazsa seçilen renk görünmez. */
  recolored: boolean;
}
function lamp(o: Lamp, send: (w: LampWrite) => Promise<unknown>): LightBridge {
  const effects = effectNames(o.effects);
  const level = (n: number): number => percentOf(n, o.maxBrightness);
  // Klavyede aralık dışı bir hız kayıtlıysa sürücü her ışık değişikliğini reddeder.
  const fitSpeed = (n: number): number => Math.min(o.maxSpeed, Math.max(0, n));
  const modesOf = (ids: readonly number[] | undefined): string[] =>
    ids ? effects.filter((f) => ids.includes(Number(f.id))).map((f) => f.name) : effects.map((f) => f.name).filter((n) => n !== "Kapalı" && n !== "Özel");
  return {
    state: {
      modes: effects.map((f) => f.name),
      mode: effects.find((f) => Number(f.id) === o.effect)?.name ?? null,
      color: o.color,
      brightness: level(o.brightness),
      ...(o.maxBrightness <= 20 ? { brightnessLevels: Array.from({ length: o.maxBrightness + 1 }, (_, i) => level(i)) } : {}),
      speed: fitSpeed(o.speed),
      speeds: Array.from({ length: o.maxSpeed + 1 }, (_, i) => i),
      colorModes: modesOf(o.colorEffects),
      speedModes: modesOf(o.speedEffects),
    },
    async write(l) {
      const effect = effects.find((x) => x.name === l.mode);
      if (!effect) throw noLightMode();
      const color = l.color ?? o.color;
      await send({
        effect: Number(effect.id),
        rgb: toRgb(color),
        brightness: Math.round(((l.brightness ?? level(o.brightness)) / 100) * o.maxBrightness),
        speed: fitSpeed(l.speed ?? o.speed),
        recolored: color.toLowerCase() !== o.color.toLowerCase(),
      });
    },
  };
}

/** Rengi ve hızı da değişebilen klavyeler. Tanınmayan sürücü için null döner; orada yalnızca mod ve parlaklık vardır. */
export async function lightBridge(lib: Library, st: KeyboardStatus): Promise<LightBridge | null> {
  const effects = st.lightingEffects ?? [];
  const settable = lib.has("setLighting");
  if (st.mchose?.lighting && settable) {
    const all = st.mchose.lighting;
    const m = all.main;
    const having = (field: "color" | "speed"): number[] => MCHOSE_ACE68_EFFECTS.filter((e) => e[field]).map((e) => e.value);
    return lamp(
      { effects, effect: m.effect, color: toHex(m.color.r, m.color.g, m.color.b), brightness: m.brightness, maxBrightness: 100, speed: m.speed, maxSpeed: 4, colorEffects: having("color"), speedEffects: having("speed") },
      ({ effect, rgb: [r, g, b], brightness, speed, recolored }) =>
        lib.call("setLighting", st.activeProfile ?? 0, { ...all, main: { ...m, effect, brightness, speed, color: { r, g, b }, rainbow: recolored ? false : m.rainbow } }),
    );
  }
  if (st.aula?.mainLighting && settable) {
    const m = st.aula.mainLighting;
    return lamp({ effects, effect: m.mode, color: toHex(m.r, m.g, m.b), brightness: m.brightness, maxBrightness: 20, speed: m.speed, maxSpeed: 4 }, ({ effect, rgb: [r, g, b], brightness, speed, recolored }) =>
      lib.call("setLighting", "main", { ...m, mode: effect, r, g, b, brightness, speed, colorful: recolored ? false : m.colorful }),
    );
  }
  if (st.aulaHfd?.lighting && settable) {
    const m = st.aulaHfd.lighting;
    return lamp({ effects, effect: m.mode, color: toHex(m.red, m.green, m.blue), brightness: m.brightness, maxBrightness: 5, speed: m.speed, maxSpeed: 5 }, ({ effect, rgb: [red, green, blue], brightness, speed, recolored }) =>
      lib.call("setLighting", { mode: effect, red, green, blue, brightness, speed, ...(recolored ? { randomColor: false } : {}) }),
    );
  }
  if (st.ajazz?.lighting && settable) {
    const m = st.ajazz.lighting;
    const bridge = lamp({ effects, effect: m.effect, color: m.color, brightness: m.brightness, maxBrightness: 5, speed: m.speed, maxSpeed: 5 }, ({ effect, rgb, brightness, speed, recolored }) =>
      lib.call("setLighting", { ...m, effect, color: toHex(...rgb), brightness, speed, rainbow: recolored ? false : m.rainbow }),
    );
    // AK820 Pro ışığını geri bildirmez.
    return { ...bridge, state: { ...bridge.state, blind: true } };
  }
  // Attack Shark K85
  if (lib.has("readLighting", "writeLighting", "writeTravelMm")) {
    const m = await lib.call<{ effect: number; rgb: { r: number; g: number; b: number }; brightness: number; speed: number; dazzle: boolean } | null>("readLighting");
    if (!m) return null;
    return lamp({ effects, effect: m.effect, color: toHex(m.rgb.r, m.rgb.g, m.rgb.b), brightness: m.brightness, maxBrightness: 4, speed: m.speed, maxSpeed: 5 }, ({ effect, rgb: [r, g, b], brightness, speed, recolored }) =>
      lib.call("writeLighting", { ...m, effect, brightness, speed, rgb: { r, g, b }, dazzle: recolored ? false : m.dazzle }),
    );
  }
  return null;
}
