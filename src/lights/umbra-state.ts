import { create } from "zustand";
import { errorText } from "../shared/errors";
import { trouble } from "../state/log";
import { saved } from "../state/storage";
import { frameOf, frameTime, isUmbra, moves, UmbraHub, type PortLight } from "./umbra";

/** Kullanıcının hub için seçtikleri. lights: null iken ışığa, fan: undefined iken fanlara hiç dokunulmaz. */
export interface UmbraChoice {
  lights: readonly PortLight[] | null;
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
      const { lights } = now();
      if (mine !== turn || !lights) return;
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
      const flashing = flash && at < flash.until ? flash : null;
      if (!flashing && flash) {
        flash = null;
        sent = 0;
      }
      const shown = flashing ? lights.map((l, i): PortLight => (i === flashing.port ? { ...l, effect: Math.floor((flashing.until - at) / 300) % 2 ? "off" : "still", color: "#ffffff", brightness: 70 } : l)) : lights;
      await h.paint(frameOf(shown, h.leds, at - started));
      sent++;
      if (mine === turn && (flashing || lights.some(moves) || sent < REPEAT)) timer = setTimeout(frame, frameTime(h.leds));
    });
  frame();
}
function keep(): void {
  const { lights, fan, demo } = now();
  if (!demo) saved.umbra.set({ lights, ...(fan === undefined ? {} : { fan }) });
}
export function setLights(lights: readonly PortLight[]): void {
  useUmbra.setState({ lights });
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
  if (now().lights) runLights();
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
    if (now().lights) runLights();
    else void queue(sendFan);
  });
  return line;
}
