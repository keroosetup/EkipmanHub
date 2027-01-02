import { create } from "zustand";
import { errorText } from "../shared/errors";
import { trouble } from "../state/log";
import { saved } from "../state/storage";
import { frameTime, isUmbra, planColors, planMoves, UmbraHub, type LightPlan, type Mode, type PortLight } from "./umbra";

/** Kullanıcının hub için seçtikleri. mode: null iken ışığa, fan: undefined iken fanlara hiç dokunulmaz. */
export interface UmbraChoice extends LightPlan {
  /** Yüzde; "board": anakart yönetir. */
  fan?: number | "board" | undefined;
}
interface UmbraState extends UmbraChoice {
  /** Portlardaki ışık sayıları; hub yoksa null. */
  leds: readonly number[] | null;
  demo: boolean;
  busy: boolean;
  failed: boolean;
}
export const useUmbra = create<UmbraState>()(() => ({ ...saved.umbra.get(), leds: null, demo: false, busy: false, failed: false }));
const now = (): UmbraState => useUmbra.getState();

const DEMO_LEDS = [12, 12, 12, 16, 0, 0, 24, 0, 0, 30];
const REPEAT = 5;
const FLASH = 3000;
/** Hub ışık yönetimini alınca yeniden bağlanır; bu süre içinde komut tekrar gönderilmez, yoksa sonsuz döngüye girerdi. */
const TAKEN = 15_000;

let hub: UmbraHub | null = null;
let lightTaken = false;
let takenAt = -TAKEN;
let fanTaken = false;
let turn = 0;
let paintedAt = -Infinity;
let timer: ReturnType<typeof setTimeout> | undefined;
let flash: { port: number; until: number } | null = null;
let line: Promise<void> = Promise.resolve();
/** İşler sırayla yapılır. Hata olursa durur ve ekranda yazar. */
function queue(work: (h: UmbraHub) => Promise<void>): Promise<void> {
  line = line.then(async () => {
    if (!hub) return;
    try {
      await work(hub);
      if (now().failed) useUmbra.setState({ failed: false });
    } catch (e) {
      trouble("Umbra hub", errorText(e));
      lightTaken = false;
      fanTaken = false;
      useUmbra.setState({ failed: true, busy: false });
    }
  });
  return line;
}
const plugged = async (): Promise<HIDDevice[]> => ((await navigator.hid?.getDevices().catch(() => [])) ?? []).filter(isUmbra);

async function sendFan(h: UmbraHub): Promise<void> {
  const { fan } = now();
  if (fan === undefined) return;
  await h.fans(fan === "board" ? null : fan, !fanTaken);
  fanTaken = fan !== "board";
}
function runLights(): void {
  const mine = ++turn;
  clearTimeout(timer);
  const started = performance.now();
  let sent = 0;
  const frame = (): void =>
    void queue(async (h) => {
      const plan = now();
      if (mine !== turn || !plan.mode) return;
      if (!lightTaken) {
        if (performance.now() - takenAt > TAKEN) {
          useUmbra.setState({ busy: true });
          await h.takeLight(async () => (await plugged())[0]);
          takenAt = performance.now();
          // Yeniden bağlanan hub fan seçimini unutur.
          fanTaken = false;
          await sendFan(h);
          useUmbra.setState({ busy: false });
        }
        lightTaken = true;
      }
      const at = performance.now();
      paintedAt = at;
      const flashing = flash && at < flash.until ? flash : null;
      if (!flashing && flash) {
        flash = null;
        sent = 0;
      }
      const colors = planColors(plan, h.leds, at - started);
      if (flashing) {
        const lit = Math.floor((flashing.until - at) / 300) % 2 ? 0 : 180;
        colors[flashing.port] = (colors[flashing.port] ?? []).map(() => [lit, lit, lit]);
      }
      await h.paint(colors.flat());
      sent++;
      if (mine === turn && (flashing || planMoves(plan) || sent < REPEAT)) timer = setTimeout(frame, frameTime(h.leds));
    });
  // Renk sürüklenirken seçimler peş peşe gelir; hub kaldırabileceğinden hızlı boyanmaz.
  timer = setTimeout(frame, Math.max(0, paintedAt + frameTime(now().leds ?? []) - performance.now()));
}
function keep(): void {
  const { on, mode, sync, merge, ports, fan, demo } = now();
  if (!demo) saved.umbra.set({ on, mode, sync, merge, ports, ...(fan === undefined ? {} : { fan }) });
}
/** Bir ışık seçildi: o çalışma şekline geçilir ve ışık açılır. picked: yalnızca "her port ayrı" iken değişecek portlar. */
export function setLight(mode: Mode, light: PortLight, picked: readonly number[] = []): void {
  useUmbra.setState(mode === "ports" ? { on: true, mode, ports: now().ports.map((l, i) => (picked.includes(i) ? light : l)) } : { on: true, mode, [mode]: light });
  keep();
  runLights();
}
export function setLightsOn(on: boolean): void {
  useUmbra.setState({ on, mode: now().mode ?? "sync" });
  keep();
  runLights();
}
export function setFan(fan: number | "board"): void {
  useUmbra.setState({ fan });
  keep();
  void queue(sendFan);
}
/** Portun hangi fan olduğu anlaşılsın diye 3 saniye beyaz yanıp söner. */
export function showPort(port: number): void {
  flash = { port, until: performance.now() + FLASH };
  runLights();
}
export function retryUmbra(): void {
  takenAt = -TAKEN;
  if (now().mode) runLights();
  else void queue(sendFan);
}
export function setDemoHub(demo: boolean): void {
  if (!hub) useUmbra.setState({ ...saved.umbra.get(), demo, leds: demo ? DEMO_LEDS : null });
}

/** Takılı hub'ı arar. Daha önce bir seçim yapıldıysa uygulanır, yapılmadıysa yalnızca okunur. */
export function scanUmbra(): Promise<void> {
  line = line.then(async () => {
    const list = await plugged();
    if (hub?.has(list)) return;
    hub = null;
    lightTaken = false;
    fanTaken = false;
    clearTimeout(timer);
    const [device] = list;
    if (device) {
      try {
        hub = await UmbraHub.open(device);
        if (!hub) await device.close();
      } catch (e) {
        trouble("Umbra hub", errorText(e));
      }
    }
    if (!hub) {
      if (!now().demo) useUmbra.setState({ leds: null, failed: !!device, busy: false });
      return;
    }
    useUmbra.setState({ ...saved.umbra.get(), leds: hub.leds, demo: false, failed: false });
    if (now().mode) runLights();
    else void queue(sendFan);
  });
  return line;
}
