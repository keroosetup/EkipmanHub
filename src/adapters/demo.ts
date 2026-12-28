import { dec, tx } from "../core/dil";
import { ANSI_60, keyId } from "../core/keys";
import type { DongleImage, KeyboardClient, KeyboardState, KeySetting, MouseClient, MouseState, Peripheral } from "../core/types";

/** VirtualMockTransport: gerçek cihaz yokken ekranları gezmek için bellekte tutulan cihazlar. */
const base = { manufacturer: "Demo", serial: "", transport: "virtual-mock" as const, interfaces: [], demo: true };
export const DEMO_MOUSE: Peripheral = { ...base, id: "demo:mouse", vendorId: 0xffff, productId: 1, name: tx("Beast X düzeni"), category: "mouse", brandId: "wlmouse" };
export const DEMO_KEYBOARD: Peripheral = { ...base, id: "demo:keyboard", vendorId: 0xffff, productId: 2, name: tx("60HE manyetik klavye"), category: "keyboard", brandId: "wraith" };

const wait = (ms = 25) => new Promise<void>((r) => setTimeout(r, ms));

export function createDemoMouse(): MouseClient {
  let pictures: DongleImage[] = [];
  const s: MouseState = {
    name: tx("Beast X düzeni"), firmware: ["Mouse (demo)", tx("Alıcı (demo)")], online: true, connection: "Wireless", batteryPercent: 78, charging: false,
    dpi: 800, dpiStages: [400, 800, 1600, 3200, 6400, 26000], dpiStagesY: [400, 800, 1600, 3200, 6400, 26000],
    dpiStageColors: ["#d9655b", "#5fb3a8", "#7d9be0", "#e0a84e", "#b98ad6", "#e6e3da"], activeDpiStage: 1, separateAxes: true,
    dpiLimits: { min: 50, max: 26000, step: 50, maxStages: 6, countEditable: true },
    pollingRateHz: 1000, pollingRates: [125, 250, 500, 1000, 2000, 4000, 8000], lod: "Medium", lods: ["Low", "Medium", "High"], lodLabels: { Low: `${dec("0.7")} mm`, Medium: `${dec("1.0")} mm`, High: `${dec("2.0")} mm` },
    debounceMs: 4, debounceMax: 20, sleepSeconds: 120, sleepOptions: [30, 60, 120, 300, 600, 1800], motionSync: true, angleSnapping: false, rippleControl: false,
    performanceMode: false, longRangeMode: false,
    buttons: { "Sol tuş": "Sol tık", "Sağ tuş": "Sağ tık", "Tekerlek": "Orta tık", "İleri": "İleri", "Geri": "Geri", "DPI tuşu": "DPI döngüsü" },
    buttonOptions: ["Sol tık", "Sağ tık", "Orta tık", "İleri", "Geri", "DPI döngüsü", "DPI artır", "DPI azalt", "Ses aç", "Ses kıs", "Sessiz", "Oynat/duraklat", "Sonraki parça", "Klavye: Ctrl", "Klavye: Shift", "Klavye: Space", "Klavye: R", "Makro 1", "Makro 2", "Makro 3", "Makro 4", "Devre dışı"],
    dongleLight: { modes: ["Kapalı", "Sabit", "Nefes alma", "Renk döngüsü", "Pil durumu göstergesi"], mode: "Pil durumu göstergesi", color: "#5fb3a8", brightness: 60, speed: 3, speeds: [1, 2, 3, 4, 5], colorModes: ["Sabit", "Nefes alma"], speedModes: ["Nefes alma", "Renk döngüsü"] },
    dongleScreen: { enabled: true, home: "mouse-stats", doubleTap: false, width: 320, height: 170, slots: 6, maxBytes: 13 * 1024 * 1024, fast: true },
    lighting: { modes: ["Kapalı", "Sabit", "Nefes alma", "Renk döngüsü"], mode: "Sabit", color: "#8a3dff", brightness: 70, colorModes: ["Sabit", "Nefes alma"] },
  };
  return {
    close: async () => {}, readStatus: async () => { await wait(); return structuredClone(s); },
    setPollingRate: async (hz) => { await wait(); s.pollingRateHz = hz; },
    setDpiStages: async (st) => { await wait(); s.dpiStages = st.map((x) => x.x); s.dpiStagesY = st.map((x) => x.y); s.dpiStageColors = st.map((x, i) => x.color ?? s.dpiStageColors?.[i] ?? "#e6e3da"); s.activeDpiStage = Math.min(s.activeDpiStage ?? 0, st.length - 1); s.dpi = s.dpiStages[s.activeDpiStage]!; },
    setActiveDpiStage: async (i) => { await wait(); s.activeDpiStage = i; s.dpi = s.dpiStages![i]!; },
    setLod: async (v) => { await wait(); s.lod = v; }, setDebounce: async (v) => { await wait(); s.debounceMs = v; }, setSleep: async (v) => { await wait(); s.sleepSeconds = v; },
    setMotionSync: async (v) => { await wait(); s.motionSync = v; }, setAngleSnapping: async (v) => { await wait(); s.angleSnapping = v; }, setRippleControl: async (v) => { await wait(); s.rippleControl = v; },
    setPerformanceMode: async (v) => { await wait(); s.performanceMode = v; }, setLongRangeMode: async (v) => { await wait(); s.longRangeMode = v; },
    setButton: async (b, a) => { await wait(); s.buttons![b] = a; }, setDongleLight: async (l) => { await wait(); s.dongleLight = structuredClone(l); }, setLighting: async (l) => { await wait(); s.lighting = structuredClone(l); }, setDongleScreen: async (v) => { await wait(); s.dongleScreen = { ...v }; },
    readDongleImages: async (on) => { on?.(1); return structuredClone(pictures); }, writeDongleImages: async (l, on) => { for (let i = 1; i <= 20; i++) { await wait(60); on?.(i / 20); } pictures = l; }, clearDongleImages: async () => { await wait(); pictures = []; }, saveMacro: async () => { await wait(); },
  };
}

export function createDemoKeyboard(): KeyboardClient {
  const keys = new Map<string, KeySetting>();
  ANSI_60.forEach((row, r) => row.forEach((code, c) => { if (code) keys.set(keyId(r, c), { travel: 1.2, rt: { enabled: false, press: 0.3, release: 0.3 }, color: "#5fb3a8" }); }));
  const s: KeyboardState = {
    name: tx("60HE manyetik klavye"), firmware: [tx("Klavye (demo)")], connection: "Wired", online: true, matrix: ANSI_60,
    travelLimits: { min: 0.1, max: 4, step: 0.1 }, rtLimits: { min: 0.1, max: 2, step: 0.1 },
    pollingRateHz: 8000, pollingRates: [1000, 2000, 4000, 8000], sleepSeconds: null, deadZone: { top: 0.1, bottom: 0.1 }, gameMode: false,
    light: { modes: ["Kapalı", "Statik", "Dalga", "Nefes alma", "Reaktif", "Gökkuşağı", "Ritim"], mode: "Statik", color: "#5fb3a8", brightness: 80, speed: 3, speeds: [1, 2, 3, 4, 5], direction: "Sağ", directions: ["Sol", "Sağ", "Yukarı", "Aşağı", "Dairesel"] },
    socd: [],
  };
  const key = (r: number, c: number) => { const v = keys.get(keyId(r, c)); if (!v) throw new Error("Bu konumda tuş yok."); return v; };
  return {
    close: async () => {}, readStatus: async () => { await wait(); return structuredClone(s); },
    setPollingRate: async (v) => { await wait(); s.pollingRateHz = v; }, setDeadZone: async (v) => { await wait(); s.deadZone = { ...v }; }, setGameMode: async (v) => { await wait(); s.gameMode = v; },
    setLight: async (v) => { await wait(); s.light = structuredClone(v); }, setSocd: async (v) => { await wait(); s.socd = structuredClone(v); },
    readKey: async (r, c) => structuredClone(key(r, c)), setKeyTravel: async (r, c, mm) => { key(r, c).travel = mm; },
    setKeyRapidTrigger: async (r, c, rt) => { key(r, c).rt = { ...rt }; }, setKeyColor: async (r, c, color) => { key(r, c).color = color; },
  };
}
