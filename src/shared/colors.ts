export type Rgb = readonly [r: number, g: number, b: number];
export const COLOR = /^#[0-9a-f]{6}$/i;
const part = (n: number): string => (n & 255).toString(16).padStart(2, "0");
export const toHex = (r: number, g: number, b: number): string => `#${part(r)}${part(g)}${part(b)}`;
export const toRgb = (color: string): Rgb => {
  const at = (i: number): number => parseInt(color.slice(i, i + 2), 16);
  return [at(1), at(3), at(5)];
};
/** Rengin en parlak hali: yalnızca tonu tutan klavye koyu rengi böyle bildirir. */
export function brightest(color: string): string {
  const [r, g, b] = toRgb(color);
  const top = Math.max(r, g, b);
  if (!top) return "#ffffff";
  const up = (n: number): number => Math.round((n * 255) / top);
  return toHex(up(r), up(g), up(b));
}
/** İki rengin her kanalı en çok `pay` kadar mı ayrılıyor? */
export function closeColor(a: string, b: string, tolerance: number): boolean {
  if (a.toLowerCase() === b.toLowerCase()) return true;
  const x = toRgb(a);
  const y = toRgb(b);
  return [0, 1, 2].every((i) => Math.abs((x[i] ?? 0) - (y[i] ?? 0)) <= tolerance);
}
/** Ton ve doygunluk (0-255) → renk; parlaklık tamdır. */
export function fromHueSat(hue: number, sat: number): string {
  const h = (hue / 255) * 6;
  const s = sat / 255;
  const channel = (n: number): number => {
    const k = (n + h) % 6;
    return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return toHex(channel(5), channel(3), channel(1));
}
export function toHueSat(color: string): [hue: number, sat: number] {
  const [r, g, b] = toRgb(color);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return [0, 0];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round((h / 6) * 255) & 255, Math.round((d / max) * 255)];
}
