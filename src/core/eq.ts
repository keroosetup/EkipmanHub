export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const EQ_LIMIT = 12;
export const PRESETS: { name: string; gains: number[] }[] = [
  { name: "Düz", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, { name: "FPS ayak sesi", gains: [-6, -5, -3, -1, 0, 1, 4, 5, 2, 0] }, { name: "Bas güçlü", gains: [6, 5, 3, 1, 0, 0, 0, 0, 0, 0] },
  { name: "Müzik", gains: [3, 2, 1, 0, -1, 0, 1, 2, 3, 3] }, { name: "Konuşma", gains: [-5, -4, -2, 0, 2, 3, 3, 2, 0, -2] }, { name: "Yumuşak tiz", gains: [0, 0, 0, 0, 0, 0, -1, -3, -4, -4] },
];
/** Yükseltme kadar kısarak sesin bozulmasını (clipping) önler. */
export const preamp = (g: readonly number[]): number => -Math.max(0, ...g);
