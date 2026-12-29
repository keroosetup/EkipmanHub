import { PlainError, pause } from "../shared/errors";
import { dec, tx } from "../shared/i18n";
import { ANSI_60, keyId } from "../shared/keys";
import type { Device, DongleImage, KeyboardClient, KeyboardState, KeySetting, MouseClient, MouseState } from "../shared/types";
import type { Driver } from "./session";

/** Gerçek cihaz yokken ekranları gezmek için bellekte tutulan iki cihaz. */
const base = { manufacturer: "Demo", serial: "", transport: "virtual-mock", interfaces: [], demo: true } satisfies Partial<Device>;
export const DEMO_MOUSE: Device = { ...base, id: "demo:mouse", vendorId: 0xffff, productId: 1, name: tx("Beast X düzeni"), category: "mouse", brandId: "wlmouse" };
export const DEMO_KEYBOARD: Device = { ...base, id: "demo:keyboard", vendorId: 0xffff, productId: 2, name: tx("60HE manyetik klavye"), category: "keyboard", brandId: "wraith" };
const DELAY = 25;

const mouseState = (): MouseState => ({
  name: DEMO_MOUSE.name,
  firmware: ["Mouse (demo)", tx("Alıcı (demo)")],
  online: true,
  connection: "Wireless",
  batteryPercent: 78,
  charging: false,
  dpi: 800,
  dpiStages: [400, 800, 1600, 3200, 6400, 26000],
  dpiStagesY: [400, 800, 1600, 3200, 6400, 26000],
  dpiStageColors: ["#d9655b", "#5fb3a8", "#7d9be0", "#e0a84e", "#b98ad6", "#e6e3da"],
  activeDpiStage: 1,
  separateAxes: true,
  dpiLimits: { min: 50, max: 26000, step: 50, maxStages: 6, countEditable: true },
  pollingRateHz: 1000,
  pollingRates: [125, 250, 500, 1000, 2000, 4000, 8000],
  lod: "Medium",
  lods: ["Low", "Medium", "High"],
  lodLabels: { Low: `${dec("0.7")} mm`, Medium: `${dec("1.0")} mm`, High: `${dec("2.0")} mm` },
  debounceMs: 4,
  debounceMax: 20,
  sleepSeconds: 120,
  sleepOptions: [30, 60, 120, 300, 600, 1800],
  motionSync: true,
  angleSnapping: false,
  rippleControl: false,
  performanceMode: false,
  longRangeMode: false,
  buttons: { "Sol tuş": "Sol tık", "Sağ tuş": "Sağ tık", Tekerlek: "Orta tık", İleri: "İleri", Geri: "Geri", "DPI tuşu": "DPI döngüsü" },
  buttonOptions: [
    "Sol tık", "Sağ tık", "Orta tık", "İleri", "Geri", "DPI döngüsü", "DPI artır", "DPI azalt", "Ses aç", "Ses kıs", "Sessiz", "Oynat/duraklat", "Sonraki parça", "Klavye: Ctrl", "Klavye: Shift",
    "Klavye: Space", "Klavye: R", "Makro 1", "Makro 2", "Makro 3", "Makro 4", "Devre dışı",
  ],
  dongleLight: {
    modes: ["Kapalı", "Sabit", "Nefes alma", "Renk döngüsü", "Pil durumu göstergesi"],
    mode: "Pil durumu göstergesi",
    color: "#5fb3a8",
    brightness: 60,
    speed: 3,
    speeds: [1, 2, 3, 4, 5],
    colorModes: ["Sabit", "Nefes alma"],
    speedModes: ["Nefes alma", "Renk döngüsü"],
  },
  dongleScreen: { enabled: true, home: "mouse-stats", doubleTap: false, width: 320, height: 170, slots: 6, maxBytes: 13 * 1024 * 1024, fast: true },
  lighting: { modes: ["Kapalı", "Sabit", "Nefes alma", "Renk döngüsü"], mode: "Sabit", color: "#8a3dff", brightness: 70, colorModes: ["Sabit", "Nefes alma"] },
});

export function createDemoMouse(): MouseClient {
  const s = mouseState();
  let pictures: DongleImage[] = [];
  /** Gerçek cihaz gibi kısa bir gecikmeyle durumu değiştirir. */
  const put =
    <T>(change: (value: T) => void) =>
    async (value: T): Promise<void> => {
      await pause(DELAY);
      change(value);
    };
  const activate = (stage: number): void => {
    s.activeDpiStage = stage;
    s.dpi = s.dpiStages?.[stage] ?? s.dpi;
  };
  return {
    close: async () => {},
    readStatus: async () => {
      await pause(DELAY);
      return structuredClone(s);
    },
    setPollingRate: put((v) => (s.pollingRateHz = v)),
    setDpiStages: put((stages) => {
      const old = s.dpiStageColors ?? [];
      s.dpiStages = stages.map((x) => x.x);
      s.dpiStagesY = stages.map((x) => x.y);
      s.dpiStageColors = stages.map((x, i) => x.color ?? old[i] ?? "#e6e3da");
      activate(Math.min(s.activeDpiStage ?? 0, stages.length - 1));
    }),
    setActiveDpiStage: put(activate),
    setLod: put((v) => (s.lod = v)),
    setDebounce: put((v) => (s.debounceMs = v)),
    setSleep: put((v) => (s.sleepSeconds = v)),
    setMotionSync: put((v) => (s.motionSync = v)),
    setAngleSnapping: put((v) => (s.angleSnapping = v)),
    setRippleControl: put((v) => (s.rippleControl = v)),
    setPerformanceMode: put((v) => (s.performanceMode = v)),
    setLongRangeMode: put((v) => (s.longRangeMode = v)),
    setButton: async (button, action) => {
      await pause(DELAY);
      s.buttons = { ...s.buttons, [button]: action };
    },
    setDongleLight: put((v) => (s.dongleLight = structuredClone(v))),
    setLighting: put((v) => (s.lighting = structuredClone(v))),
    setDongleScreen: put((v) => (s.dongleScreen = { ...v })),
    readDongleImages: async (on) => {
      on?.(1);
      return structuredClone(pictures);
    },
    writeDongleImages: async (images, on) => {
      for (let i = 1; i <= 20; i++) {
        await pause(60);
        on?.(i / 20);
      }
      pictures = images;
    },
    clearDongleImages: async () => {
      await pause(DELAY);
      pictures = [];
    },
  };
}

const keyboardState = (): KeyboardState => ({
  name: DEMO_KEYBOARD.name,
  firmware: [tx("Klavye (demo)")],
  connection: "Wired",
  online: true,
  matrix: ANSI_60,
  travelLimits: { min: 0.1, max: 4, step: 0.1 },
  rtLimits: { min: 0.1, max: 2, step: 0.1 },
  pollingRateHz: 8000,
  pollingRates: [1000, 2000, 4000, 8000],
  sleepSeconds: null,
  deadZone: { top: 0.1, bottom: 0.1 },
  gameMode: false,
  light: {
    modes: ["Kapalı", "Statik", "Dalga", "Nefes alma", "Reaktif", "Gökkuşağı", "Ritim"],
    mode: "Statik",
    color: "#5fb3a8",
    brightness: 80,
    speed: 3,
    speeds: [1, 2, 3, 4, 5],
    direction: "Sağ",
    directions: ["Sol", "Sağ", "Yukarı", "Aşağı", "Dairesel"],
  },
  socd: [],
});
export function createDemoKeyboard(): KeyboardClient {
  const s = keyboardState();
  const keys = new Map<string, KeySetting>();
  for (const [r, row] of ANSI_60.entries()) for (const [c, code] of row.entries()) if (code) keys.set(keyId(r, c), { travel: 1.2, rt: { enabled: false, press: 0.3, release: 0.3 }, color: "#5fb3a8" });
  const key = (r: number, c: number): KeySetting => {
    const found = keys.get(keyId(r, c));
    if (!found) throw new PlainError(tx("Bu konumda tuş yok."));
    return found;
  };
  return {
    close: async () => {},
    readStatus: async () => {
      await pause(DELAY);
      return structuredClone(s);
    },
    setPollingRate: async (v) => {
      await pause(DELAY);
      s.pollingRateHz = v;
    },
    setDeadZone: async (v) => {
      await pause(DELAY);
      s.deadZone = { ...v };
    },
    setGameMode: async (v) => {
      await pause(DELAY);
      s.gameMode = v;
    },
    setLight: async (v) => {
      await pause(DELAY);
      s.light = structuredClone(v);
    },
    setSocd: async (v) => {
      await pause(DELAY);
      s.socd = structuredClone(v);
    },
    readKey: async (r, c) => structuredClone(key(r, c)),
    setKeyTravel: async (r, c, mm) => {
      key(r, c).travel = mm;
    },
    setKeyRapidTrigger: async (r, c, rt) => {
      key(r, c).rt = { ...rt };
    },
    setKeyColor: async (r, c, color) => {
      key(r, c).color = color;
    },
  };
}
export const demo: Driver = {
  id: "demo",
  open: async (d) => {
    if (d.id === DEMO_MOUSE.id) return { kind: "mouse", client: createDemoMouse() };
    return d.id === DEMO_KEYBOARD.id ? { kind: "keyboard", client: createDemoKeyboard() } : null;
  },
};
