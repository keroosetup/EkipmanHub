import { applyPalette, GIFEncoder, quantize } from "gifenc";
import type { DongleImage } from "./types";

/** Kırpma: zoom 1 = ekranı tam doldurur; x ve y, taşan kısmın ortadan kaydırılması (-1 … 1). */
export interface Crop { zoom: number; x: number; y: number; back: string }
export const CROP: Crop = { zoom: 1, x: 0, y: 0, back: "#000000" };
/** Kaynağın ekrandaki yeri. Önizleme de gönderilen resim de aynı hesabı kullanır. */
export function place(sw: number, sh: number, w: number, h: number, c: Crop): { x: number; y: number; w: number; h: number } {
  const s = Math.max(w / sw, h / sh) * c.zoom, dw = sw * s, dh = sh * s;
  return { x: (w - dw) / 2 + (c.x * Math.abs(dw - w)) / 2, y: (h - dh) / 2 + (c.y * Math.abs(dh - h)) / 2, w: dw, h: dh };
}
/** Resmin tamamının göründüğü en küçük yakınlık. */
export const fitZoom = (sw: number, sh: number, w: number, h: number): number => Math.min(w / sw, h / sh) / Math.max(w / sw, h / sh);
/** Uzun animasyondan eşit aralıklarla kare seçer; toplam süre korunur. */
export function pickFrames(delays: readonly number[], max: number): { at: number; delay: number }[] {
  const n = delays.length, take = Math.min(n, max), out: { at: number; delay: number }[] = [];
  for (let i = 0; i < take; i++) { const a = Math.floor((i * n) / take), b = Math.floor(((i + 1) * n) / take); out.push({ at: a, delay: Math.max(20, delays.slice(a, b).reduce((s, d) => s + d, 0)) }); }
  return out;
}
const soon = () => new Promise<void>((r) => setTimeout(r, 0));
interface Decoder { tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null }; completed: Promise<void>; decode(o: { frameIndex: number }): Promise<{ image: VideoFrame }>; close(): void }
/** Dosyayı alıcının ekranına göre keser: tek kare JPEG, hareketli resim GIF olur. */
export async function convert(file: Blob, w: number, h: number, crop: Crop, maxFrames: number, on?: (done: number) => void): Promise<DongleImage> {
  const canvas = new OffscreenCanvas(w, h), g = canvas.getContext("2d", { willReadFrequently: true })!; g.imageSmoothingQuality = "high";
  const draw = (img: CanvasImageSource, sw: number, sh: number) => { const p = place(sw, sh, w, h, crop); g.fillStyle = crop.back; g.fillRect(0, 0, w, h); g.drawImage(img, p.x, p.y, p.w, p.h); };
  const Dec = (globalThis as unknown as { ImageDecoder?: { new (o: { data: ArrayBuffer; type: string }): Decoder } }).ImageDecoder;
  if (Dec && /gif|webp|avif|apng/.test(file.type)) {
    const d = new Dec({ data: await file.arrayBuffer(), type: file.type });
    try {
      await d.tracks.ready; await d.completed; const count = d.tracks.selectedTrack?.frameCount ?? 1;
      if (count > 1) {
        const delays: number[] = []; for (let i = 0; i < count; i++) { const { image } = await d.decode({ frameIndex: i }); delays.push((image.duration ?? 100000) / 1000); image.close(); }
        const frames = pickFrames(delays, maxFrames), gif = GIFEncoder();
        for (const [i, f] of frames.entries()) {
          const { image } = await d.decode({ frameIndex: f.at }); draw(image, image.displayWidth, image.displayHeight); image.close();
          const px = g.getImageData(0, 0, w, h).data, palette = quantize(px, 256); gif.writeFrame(applyPalette(px, palette), w, h, { palette, delay: f.delay, ...(i ? {} : { repeat: 0 }) }); on?.((i + 1) / frames.length); await soon();
        }
        gif.finish(); return { width: w, height: h, format: "gif", data: gif.bytes() };
      }
    } finally { d.close(); }
  }
  const img = await createImageBitmap(file); draw(img, img.width, img.height); img.close(); on?.(1);
  return { width: w, height: h, format: "jpeg", data: new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })).arrayBuffer()) };
}
export const sizeText = (n: number): string => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** Kabaca gönderme süresi (saniye): paket başına yaklaşık 4 ms. */
export const sendSeconds = (bytes: number, fast: boolean): number => Math.ceil(((bytes / (fast ? 496 : 32)) * 4) / 1000);
