import { applyPalette, GIFEncoder, quantize } from "gifenc";
import type { DongleImage } from "../shared/types";

/** Kırpma: zoom 1 = ekranı tam doldurur; x ve y, taşan kısmın ortadan kaydırılması (-1 … 1). */
export interface Crop {
  zoom: number;
  x: number;
  y: number;
  back: string;
}
export const CROP: Crop = { zoom: 1, x: 0, y: 0, back: "#000000" };
export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Kaynağın ekrandaki yeri. Önizleme de gönderilen resim de aynı hesabı kullanır. */
export function place(sourceW: number, sourceH: number, w: number, h: number, crop: Crop): Place {
  const scale = Math.max(w / sourceW, h / sourceH) * crop.zoom;
  const width = sourceW * scale;
  const height = sourceH * scale;
  return { x: (w - width) / 2 + (crop.x * Math.abs(width - w)) / 2, y: (h - height) / 2 + (crop.y * Math.abs(height - h)) / 2, w: width, h: height };
}
/** Resmin tamamının göründüğü en küçük yakınlık. */
export const fitZoom = (sourceW: number, sourceH: number, w: number, h: number): number => Math.min(w / sourceW, h / sourceH) / Math.max(w / sourceW, h / sourceH);

/** Uzun animasyondan eşit aralıklarla kare seçer; toplam süre korunur. */
export function pickFrames(delays: readonly number[], max: number): { at: number; delay: number }[] {
  const take = Math.min(delays.length, max);
  const from = (i: number): number => Math.floor((i * delays.length) / take);
  return Array.from({ length: take }, (_, i) => ({ at: from(i), delay: Math.max(20, delays.slice(from(i), from(i + 1)).reduce((a, b) => a + b, 0)) }));
}

/** Chromium'un resim çözücüsü (WebCodecs). */
interface Decoder {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  completed: Promise<void>;
  decode(options: { frameIndex: number }): Promise<{ image: VideoFrame }>;
  close(): void;
}
type DecoderClass = new (options: { data: ArrayBuffer; type: string }) => Decoder;
const decoderClass = (): DecoderClass | undefined => (globalThis as unknown as { ImageDecoder?: DecoderClass }).ImageDecoder;
const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const DEFAULT_DELAY_US = 100_000;

type Draw = (image: CanvasImageSource, w: number, h: number) => void;
async function animated(file: Blob, w: number, h: number, g: OffscreenCanvasRenderingContext2D, draw: Draw, maxFrames: number, onProgress: ((done: number) => void) | undefined): Promise<DongleImage | null> {
  const Decoder = decoderClass();
  if (!Decoder || !/gif|webp|avif|apng/.test(file.type)) return null;
  const decoder = new Decoder({ data: await file.arrayBuffer(), type: file.type });
  try {
    await decoder.tracks.ready;
    await decoder.completed;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
    if (count <= 1) return null;
    const delays: number[] = [];
    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      delays.push((image.duration ?? DEFAULT_DELAY_US) / 1000);
      image.close();
    }
    const frames = pickFrames(delays, maxFrames);
    const gif = GIFEncoder();
    for (const [i, frame] of frames.entries()) {
      const { image } = await decoder.decode({ frameIndex: frame.at });
      draw(image, image.displayWidth, image.displayHeight);
      image.close();
      const px = g.getImageData(0, 0, w, h).data;
      const palette = quantize(px, 256);
      gif.writeFrame(applyPalette(px, palette), w, h, { palette, delay: frame.delay, ...(i ? {} : { repeat: 0 }) });
      onProgress?.((i + 1) / frames.length);
      await breathe();
    }
    gif.finish();
    return { width: w, height: h, format: "gif", data: gif.bytes() };
  } finally {
    decoder.close();
  }
}
/** Dosyayı alıcının ekranına göre keser: tek kare JPEG, hareketli resim GIF olur. */
export async function convert(file: Blob, w: number, h: number, crop: Crop, maxFrames: number, onProgress?: (done: number) => void): Promise<DongleImage> {
  const canvas = new OffscreenCanvas(w, h);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("Çizim alanı açılamadı");
  g.imageSmoothingQuality = "high";
  const draw: Draw = (image, sourceW, sourceH) => {
    const p = place(sourceW, sourceH, w, h, crop);
    g.fillStyle = crop.back;
    g.fillRect(0, 0, w, h);
    g.drawImage(image, p.x, p.y, p.w, p.h);
  };
  const moving = await animated(file, w, h, g, draw, maxFrames, onProgress);
  if (moving) return moving;
  const image = await createImageBitmap(file);
  draw(image, image.width, image.height);
  image.close();
  onProgress?.(1);
  const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
  return { width: w, height: h, format: "jpeg", data: new Uint8Array(await jpeg.arrayBuffer()) };
}
const MB = 1024 * 1024;
export const sizeText = (bytes: number): string => (bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MB).toFixed(1)} MB`);
/** Kabaca gönderme süresi (saniye): paket başına yaklaşık 4 ms. */
export const sendSeconds = (bytes: number, fast: boolean): number => Math.ceil(((bytes / (fast ? 496 : 32)) * 4) / 1000);
