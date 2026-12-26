import { useEffect, useRef, useState, type ReactNode } from "react";
import { cutBackground } from "../core/cutout";
import { TYPE, type Product } from "../core/products";

/** Kenardaki boşluğu (saydam veya beyaz) bulur; ürün kartta büyük görünsün diye kırpılır. */
export function contentBox(px: Uint8ClampedArray, w: number, h: number, cut = false): { x: number; y: number; w: number; h: number } | null {
  const empty = (i: number) => px[i + 3]! < 12 || (!cut && px[i]! > 246 && px[i + 1]! > 246 && px[i + 2]! > 246);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!empty((y * w + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const done = new Map<string, string>(), used = new Set<string>();
/** Program açılırken bir kez: önceden hazırlanmış görselleri belleğe alır, böylece kartlar ilk karede dolu gelir. */
export async function warmImages() { for (const [k, v] of Object.entries((await window.uph?.cutLoad().catch(() => null)) ?? {})) done.set(k, v); }
const keepOnDisk = (key: string, data?: string) => { if (!key.startsWith("1400:") || used.has(key)) return; used.add(key); void window.uph?.cutSave(key, data).catch(() => undefined); };
/** Arka planı saydam yapar, boşluğu kırpar. */
export async function trim(url: string, holes = false): Promise<string> { return (await clean(url, holes)).url; }
/** ok: ürün saydam zeminde; değilse fotoğrafın arka planı ayrılamamıştır. */
export async function clean(url: string, holes = false): Promise<{ url: string; ok: boolean }> {
  const img = new Image(); img.src = url; await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  c.width = W; c.height = H; g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, W, H), cut = cutBackground(data.data, W, H, holes), b = contentBox(data.data, W, H, cut);
  let clear = 0; for (const i of [3, (W - 1) * 4 + 3, (H - 1) * W * 4 + 3, W * H * 4 - 1]) if (data.data[i]! < 12) clear++;
  const ok = cut || clear >= 3;
  if (!b || (!cut && b.w > W * 0.95 && b.h > H * 0.95)) return { url, ok };
  if (cut) g.putImageData(data, 0, 0);
  const o = document.createElement("canvas"); o.width = b.w; o.height = b.h; o.getContext("2d")!.drawImage(c, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  return { url: o.toDataURL("image/webp", 0.96), ok };
}
async function load(product: Product, width: number): Promise<string | null> {
  const key = `${width}:${product.image}`, hit = done.get(key); if (hit) { keepOnDisk(key); return hit; }
  let first: string | null = null;
  // Arka planı temiz ayrılan ilk fotoğraf kullanılır; hiçbiri olmazsa mağazanın ana fotoğrafı.
  for (const image of [product.image, ...(product.more ?? [])]) {
    const raw = await window.uph?.productImage(image, width).catch(() => null); if (!raw) continue;
    const c = await clean(raw, TYPE.audio!.test(product.type)).catch(() => ({ url: raw, ok: false })); first ??= c.url;
    if (c.ok) { done.set(key, c.url); keepOnDisk(key, c.url); return c.url; }
  }
  if (first) { done.set(key, first); keepOnDisk(key, first); } return first;
}
/** Görsel bir kez diske indirilir; sonraki açılışlarda internet gerekmez. */
export function ShopImage({ product, width, className, fallback }: { product: Product; width: number; className: string; fallback: ReactNode }) {
  const [src, setSrc] = useState<string | null | undefined>(() => done.get(`${width}:${product.image}`)), box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let live = true; setSrc(done.get(`${width}:${product.image}`));
    const seen = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; seen.disconnect(); void load(product, width).then((v) => { if (live) setSrc(v); }); }, { rootMargin: "200px" });
    seen.observe(box.current!); return () => { live = false; seen.disconnect(); };
  }, [product.image, width]);
  return <span ref={box} className="block h-full w-full">{src ? <img src={src} decoding="sync" alt={product.title} className={className} onError={() => setSrc(null)} /> : fallback}</span>;
}
