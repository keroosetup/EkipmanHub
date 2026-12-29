import type { MouseStatus } from "@openmouse/protocol/drivers";
import { WLMOUSE_BUTTON_OPTIONS } from "@openmouse/protocol/wlmouse";
import { toHex, toRgb } from "../shared/colors";
import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import TABLE from "../shared/data/wlmouse-light.json";
import type { Light, MouseState } from "../shared/types";
import type { Library } from "./library";

/* WLMouse: alıcı ışığı ve tuş atamaları. Paketler Creationsss/wl-mouse (AGPL-3.0) projesindeki tanıma göre. */
const FX: Readonly<Record<number, string>> = { 0: "Kapalı", 1: "Renk döngüsü", 2: "Dalga", 4: "Sabit", 5: "Nefes alma", 6: "Pil durumu göstergesi" };
const WAVE_CODE = 2;
/** Dalga modunun altı hızı. */
const WAVE = [28, 48, 68, 88, 108, 128] as const;
const BUTTONS: readonly string[] = WLMOUSE_BUTTON_OPTIONS;
interface Row {
  id: number;
  fx: number[];
  wired: boolean;
}

export interface WlExtras {
  read(st: MouseStatus): Promise<Partial<MouseState>>;
  setLight?: (l: Light) => Promise<void>;
}
export function wlExtras(lib: Library): WlExtras | null {
  const device = lib.device;
  if (device?.vendorId !== 0x36a7 || !lib.has("request")) return null;
  const row = (TABLE as Record<string, Row>)[device.productId.toString(16)];
  const codes = row ? [0, ...row.fx] : [];
  const target = row?.wired ? 2 : row?.id;
  const zone = row?.wired ? 1 : 0;
  const ask = (command: number, length: number, args: number[]): Promise<Uint8Array> => lib.call("request", { target, page: 2, command, length, args, attempts: 4 });

  const readLight = async (): Promise<Light | null> => {
    const effect = await ask(0x80, 26, [1]);
    const level = await ask(0x82, 3, [1, zone]);
    const code = effect[2] ?? -1;
    const mode = FX[code];
    if (!codes.includes(code) || mode === undefined) return null;
    const raw = (7 - (effect[4] ?? 4)) & 0xff;
    const speed = code === WAVE_CODE ? WAVE.findIndex((w) => w === raw) + 1 : raw;
    return {
      modes: codes.flatMap((x) => FX[x] ?? []),
      mode,
      color: toHex(effect[5] ?? 255, effect[6] ?? 255, effect[7] ?? 255),
      brightness: Math.ceil(((level[2] ?? 255) * 100) / 255),
      speed: speed >= 1 && speed <= 6 ? speed : 3,
      speeds: [1, 2, 3, 4, 5, 6],
      colorModes: ["Sabit", "Nefes alma"],
      speedModes: ["Dalga", "Nefes alma"],
    };
  };
  const setLight = async (l: Light): Promise<void> => {
    const code = codes.find((c) => FX[c] === l.mode);
    if (code === undefined) throw new PlainError(tx("Bu alıcıda böyle bir ışık modu yok."));
    const speed = l.speed ?? 3;
    const wave = code === WAVE_CODE;
    await ask(0x02, 3, [1, zone, Math.floor(((l.brightness ?? 100) * 255) / 100)]);
    await ask(0x00, 8, [1, 0, code, wave ? 1 : 0, (7 - (wave ? (WAVE[speed - 1] ?? WAVE[2]) : speed)) & 0xff, ...toRgb(l.color ?? "#ffffff")]);
  };
  return {
    async read(st) {
      const dongleLight = row ? await readLight().catch(() => null) : null;
      const fromStatus = st.buttonMappings ?? null;
      const map = fromStatus ?? (lib.has("readButtonMappings") ? await lib.call<Record<string, string> | null>("readButtonMappings", st.activeProfile ?? 1).catch(() => null) : null);
      const buttons = map && Object.keys(map).length === 5 ? { buttons: map, buttonOptions: [...new Set([...BUTTONS, ...Object.values(map)])] } : {};
      return { dongleLight, ...buttons };
    },
    ...(row ? { setLight } : {}),
  };
}
