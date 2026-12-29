import type { MouseStatus } from "@openmouse/protocol/drivers";
import type { DpiLimits, DpiStage, Lod, MouseClient, MouseState } from "../shared/types";
import { Library } from "./library";
import { lightOf, receiver } from "./receiver";
import { wlExtras } from "./wlmouse";

const LODS: readonly Lod[] = ["Low", "Medium", "High"];
const hasStages = (st: MouseStatus, lib: Library): boolean => !!st.dpiStages?.length && lib.has("setDpiStageValue");

function dpiLimits(st: MouseStatus, lib: Library, count: number): DpiLimits | null {
  const editor = st.ui?.dpiStageEditor;
  if (editor) {
    return { min: editor.minDpi, max: editor.maxDpi, step: editor.stepDpi, maxStages: editor.maxStages, countEditable: editor.countEditable !== false && lib.has("setDpiStageCount") };
  }
  const options = lib.now<number[]>("getDpiOptions");
  const [min, next] = options ?? [];
  const max = options?.at(-1);
  return min !== undefined && next !== undefined && max !== undefined ? { min, max, step: next - min, maxStages: count, countEditable: false } : null;
}
function shownName(st: MouseStatus): string {
  if (!st.name.toLowerCase().startsWith(st.brand.toLowerCase())) return `${st.brand} ${st.name}`;
  // "Attack Shark mouse (1d57:fa60)": numara kullanıcıya bir şey söylemez.
  return st.name.replace(/^(Attack Shark mouse) \(.*\)$/, "$1");
}

/** Kitaplığın durum nesnesi → uygulamanın durum nesnesi. */
export function mapMouse(st: MouseStatus, lib: Library): MouseState {
  const ui = st.ui ?? {};
  const ready = ui.settingsReady !== false;
  const shown = <T>(value: T, hidden?: boolean): T | null => (ready && !hidden ? value : null);
  const many = hasStages(st, lib);
  const stages = many ? (st.dpiStages ?? []) : [st.dpi];
  const limits = dpiLimits(st, lib, stages.length);
  const rates = st.supportedPollingRates ?? lib.now<number[]>("getSupportedPollingRates") ?? [];
  const processing = ui.hideProcessingCard;
  // MCHOSE MagDock mouse değil, ışıklı şarj tabanıdır: ayar ızgarası olmasa da ışığı değişir.
  const lit = (ready || ui.family === "mchose-dock") && st.lighting;
  return {
    name: shownName(st),
    firmware: st.firmware ?? [],
    online: !ui.receiverOnly,
    connection: st.connectionType ?? null,
    batteryPercent: st.batteryPercent,
    charging: /^(Charging|Almost)/.test(st.batteryState),
    dpi: st.dpi,
    ...(ready && limits ? { dpiStages: stages, dpiStagesY: many ? st.dpiStagesY : [st.dpiY ?? st.dpi], dpiStageColors: many ? st.dpiStageColors : undefined, dpiLimits: limits } : {}),
    ...(many ? { activeDpiStage: st.activeDpiStage } : {}),
    separateAxes: !!st.supportsSeparateDpiAxes,
    pollingRateHz: st.pollingRateHz,
    pollingRates: ready && !ui.pollingReadOnly && !ui.hidePollingCard ? rates : [],
    lod: shown(st.liftOffDistance),
    lods: st.supportedLiftOffDistances ?? LODS.filter((x) => x !== "Low" || !ui.hideLodLow),
    debounceMs: shown(st.debounceMs),
    debounceOptions: lib.now<number[]>("getDebounceOptions"),
    debounceMax: lib.now<number>("getDebounceMaxMs"),
    sleepSeconds: shown(st.sleepTimeout, ui.hideSleepCard),
    sleepOptions: lib.now<number[]>("getSleepOptions"),
    motionSync: shown(st.motionSync, processing || ui.hideMotionSync),
    angleSnapping: shown(st.angleSnapping, processing || ui.hideAngleSnapping),
    rippleControl: shown(st.rippleControl, processing || ui.hideRippleControl),
    performanceMode: shown(st.performanceMode ?? st.hyperMode),
    turboMode: shown(st.turboMode),
    longRangeMode: shown(st.longRangeMode),
    ...(ready && st.buttonMappings && st.buttonOptions ? { buttons: st.buttonMappings, buttonOptions: st.buttonOptions } : {}),
    lighting: lit ? lightOf(lit) : null,
  };
}

export function wrapMouse(raw: object): MouseClient {
  const lib = new Library(raw);
  const wl = wlExtras(lib);
  const rx = receiver(lib);
  let last: MouseStatus | null = null;

  const readStatus = async (): Promise<MouseState> => {
    const st = await lib.call<MouseStatus>("readStatus");
    last = st;
    const talks = st.ui?.settingsReady !== false || st.ui.receiverOnly || st.ui.family === "mchose-dock";
    const own = talks ? rx.read(st) : {};
    const more = await wl?.read(st);
    return { ...mapMouse(st, lib), ...own, ...more, dongleLight: more?.dongleLight ?? own.dongleLight ?? null };
  };
  const setDpiStages = async (next: DpiStage[]): Promise<void> => {
    const now = last?.dpiStages ?? [];
    const [first] = next;
    if (!first) return;
    if (!now.length || !lib.has("setDpiStageValue")) {
      await lib.call("setDpi", first.x, first.y);
      return;
    }
    if (next.length !== now.length) await lib.call("setDpiStageCount", next.length);
    for (const [i, stage] of next.entries()) {
      const y = last?.dpiStagesY?.[i] ?? now[i];
      if (now[i] !== stage.x || y !== stage.y) await (stage.x === stage.y ? lib.call("setDpiStageValue", i, stage.x) : lib.call("setDpiStageValue", i, stage.x, stage.y));
      if (stage.color && lib.has("setDpiStageColor") && last?.dpiStageColors?.[i]?.toLowerCase() !== stage.color.toLowerCase()) await lib.call("setDpiStageColor", i, stage.color);
    }
  };
  return {
    open: async () => {
      if (lib.has("open")) await lib.call("open");
    },
    close: async () => {
      if (lib.has("close")) await lib.call("close");
    },
    readStatus,
    setPollingRate: lib.writer("setPollingRate"),
    setActiveDpiStage: lib.writer("setActiveDpiStage"),
    setLod: lib.writer("setLiftOffDistance"),
    setDebounce: lib.writer("setDebounceTime"),
    setSleep: lib.writer("setSleepTimeout"),
    setMotionSync: lib.writer("setMotionSync"),
    setAngleSnapping: lib.writer("setAngleSnapping"),
    setRippleControl: lib.writer("setRippleControl"),
    setPerformanceMode: lib.writer("setPerformanceMode", "setHyperMode"),
    setTurboMode: lib.writer("setTurboMode"),
    setLongRangeMode: lib.writer("setLongRangeMode"),
    setButton: lib.has("setButtonMapping") ? (button, action) => lib.call("setButtonMapping", button, action) : undefined,
    ...rx.writes,
    ...(wl?.setLight ? { setDongleLight: wl.setLight } : {}),
    setDpiStages: lib.has("setDpi") || lib.has("setDpiStageValue") ? setDpiStages : undefined,
  };
}
