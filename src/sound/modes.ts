import { tx } from "../shared/i18n";

export type ModeId = "off" | "game" | "film" | "music";
export interface SoundMode {
  id: ModeId;
  name: string;
  help: string;
  gains: readonly number[];
}
/** Kulaklık ses modları. Ayrıntılı ekolayzerdeki hazır ayarlardan bağımsız, tek tıkla uygulanır. */
export const MODES: readonly SoundMode[] = [
  { id: "off", name: tx("Kapalı"), help: tx("Sese dokunmaz, kulaklığın kendi sesi."), gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: "game", name: tx("Oyun"), help: tx("Bası kısar, ayak sesi ve şarjör gibi ince sesleri öne çıkarır."), gains: [-6, -5, -3, -1, 0, 1, 4, 5, 2, 0] },
  { id: "film", name: tx("Film"), help: tx("Patlamalara derinlik verir, konuşmaları belirginleştirir."), gains: [5, 4, 2, 0, 1, 2, 3, 2, 1, 1] },
  { id: "music", name: tx("Müzik"), help: tx("Bas ve tizi dengeli biçimde canlandırır."), gains: [3, 2, 1, 0, -1, 0, 1, 2, 3, 3] },
];
export const modeOf = (gains: readonly number[]): ModeId | undefined => MODES.find((m) => m.gains.every((g, i) => g === gains[i]))?.id;
export const gainsOf = (id: ModeId): number[] => [...(MODES.find((m) => m.id === id)?.gains ?? [])];

export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const EQ_LIMIT = 12;
export const PRESETS: readonly { name: string; gains: readonly number[] }[] = [
  { name: tx("Düz"), gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { name: tx("FPS ayak sesi"), gains: [-6, -5, -3, -1, 0, 1, 4, 5, 2, 0] },
  { name: tx("Bas güçlü"), gains: [6, 5, 3, 1, 0, 0, 0, 0, 0, 0] },
  { name: tx("Müzik"), gains: [3, 2, 1, 0, -1, 0, 1, 2, 3, 3] },
  { name: tx("Konuşma"), gains: [-5, -4, -2, 0, 2, 3, 3, 2, 0, -2] },
  { name: tx("Yumuşak tiz"), gains: [0, 0, 0, 0, 0, 0, -1, -3, -4, -4] },
];
/** Yükseltme kadar kısarak sesin bozulmasını önler (dB). */
export const preamp = (gains: readonly number[]): number => -Math.max(0, ...gains);
/** Hepsi sıfır: ses modu kapalı sayılır. */
export const isFlat = (gains: readonly number[] | undefined): boolean => !gains || gains.every((g) => g === 0);
