import { create } from "zustand";
import type { SoundFlow } from "../shared/api";
import { saved, type AutoSettings } from "../state/storage";
import type { Match } from "./auto";

export interface SoundState {
  /** Ses modu açık olan kulaklığın anahtarı. */
  on: string | null;
  busy: boolean;
  problem: string | null;
  /** Sesin kulaklığa ulaşıp ulaşmadığı: ses çaldıkça Windows tarafında ölçülür. */
  flow: SoundFlow;
  /** Öndeki program yüzünden geçici olarak açılan mod. */
  auto: Match | null;
  /** Konuşmadığında kısılan mikrofonun Windows'taki adı. */
  gate: string | null;
  gateBusy: boolean;
  talking: boolean;
}
export const useSound = create<SoundState>(() => ({ on: null, busy: false, problem: null, flow: "wait", auto: null, gate: null, gateBusy: false, talking: true }));
export const useAuto = create<AutoSettings>(() => saved.auto.get());
