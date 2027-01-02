import { create } from "zustand";
import { toRgb, type Rgb } from "../shared/colors";
import { errorText } from "../shared/errors";
import { trouble } from "../state/log";
import { saved } from "../state/storage";
import { isLampArray, LampArray } from "./lamp-array";
import { scanUmbra } from "./umbra-state";

/** own: cihazın kendi ışığı; uygulama hiçbir şey yazmaz. */
export type CaseMode = "own" | "still" | "breathe" | "cycle" | "off";
export interface CaseLight {
  mode: CaseMode;
  color: string;
  brightness: number;
}
interface CaseState extends CaseLight {
  /** Bulunan kasa parçaları; ilk tarama bitmediyse null. */
  found: readonly { name: string; lamps: number }[] | null;
  failed: boolean;
}
export const useCase = create<CaseState>()(() => ({ ...saved.caseLight.get(), found: null, failed: false }));
const now = (): CaseState => useCase.getState();

const FRAME = 66;
const BREATH = 4000;
const TURN = 12_000;
/** Seçilen ışığın o andaki rengi. */
export function colorAt({ mode, color, brightness }: CaseLight, ms: number): Rgb {
  const scale = (rgb: Rgb, k: number): Rgb => [Math.round(rgb[0] * k), Math.round(rgb[1] * k), Math.round(rgb[2] * k)];
  const k = brightness / 100;
  if (mode === "off") return [0, 0, 0];
  if (mode === "breathe") return scale(toRgb(color), k * (0.05 + 0.95 * (0.5 - 0.5 * Math.cos((2 * Math.PI * ms) / BREATH))));
  if (mode === "cycle") {
    const hue = ((ms % TURN) / TURN) * 6;
    const wave = (shift: number): number => Math.round(255 * Math.min(1, Math.max(0, Math.abs(((hue + shift) % 6) - 3) - 1)));
    return scale([wave(0), wave(4), wave(2)], k);
  }
  return scale(toRgb(color), k);
}

let arrays: LampArray[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
/** Sırada bekleyen iş; iki yazma birbirine karışmaz. */
let line: Promise<void> = Promise.resolve();
/** Her yeni seçim sayıyı artırır: eski efekt kendini durdurur. */
let turn = 0;
async function each(work: (a: LampArray) => Promise<void>): Promise<void> {
  let bad = 0;
  for (const a of arrays) {
    try {
      await work(a);
    } catch (e) {
      bad++;
      trouble("Kasa ışığı", errorText(e));
    }
  }
  if (now().failed !== bad > 0) useCase.setState({ failed: bad > 0 });
}
function apply(own = false): void {
  const mine = ++turn;
  clearTimeout(timer);
  const light: CaseLight = { mode: now().mode, color: now().color, brightness: now().brightness };
  if (!arrays.length || (light.mode === "own" && !own)) return;
  const moving = light.mode === "breathe" || light.mode === "cycle";
  const started = performance.now();
  const frame = (): void => {
    line = line.then(async () => {
      if (mine !== turn) return;
      await each((a) => a.paint(colorAt(light, performance.now() - started)));
      // Yazılamayan cihaza efekt sürdürülmez.
      if (moving && mine === turn && !now().failed) timer = setTimeout(frame, Math.max(FRAME, ...arrays.map((a) => a.rest)));
    });
  };
  line = line.then(() => (mine === turn ? each((a) => a.setOwn(light.mode === "own")) : undefined));
  if (light.mode !== "own") frame();
}
export function setCaseLight(change: Partial<CaseLight>): void {
  useCase.setState(change);
  const { mode, color, brightness } = now();
  saved.caseLight.set({ mode, color, brightness });
  apply(true);
}
export const retryCase = (): void => apply(true);

let scanning: Promise<void> = Promise.resolve();
/** Takılan ve çıkan parçalar. Kullanıcı daha önce bir ışık seçtiyse yeni takılana da uygulanır. */
export function scanCase(): Promise<void> {
  void scanUmbra();
  scanning = scanning.then(async () => {
    const list = (await navigator.hid?.getDevices().catch(() => [])) ?? [];
    const next: LampArray[] = [];
    for (const d of list.filter(isLampArray)) {
      const old = arrays.find((a) => a.device === d && d.opened);
      try {
        const a = old ?? (await LampArray.open(d));
        if (a?.inCase) next.push(a);
        else if (d.opened) await d.close();
      } catch (e) {
        trouble("Kasa ışığı", errorText(e));
      }
    }
    const changed = next.length !== arrays.length || next.some((a, i) => a !== arrays[i]);
    arrays = next;
    if (changed || !now().found) useCase.setState({ found: next.map((a) => ({ name: a.device.productName, lamps: a.lamps })), failed: false });
    if (changed) apply();
  });
  return scanning;
}
