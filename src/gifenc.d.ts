declare module "gifenc" {
  export type Palette = number[][];
  interface Frame {
    palette?: Palette;
    delay?: number;
    repeat?: number;
  }
  export function GIFEncoder(): { writeFrame(index: Uint8Array, w: number, h: number, frame?: Frame): void; finish(): void; bytes(): Uint8Array };
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number): Palette;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette): Uint8Array;
}
