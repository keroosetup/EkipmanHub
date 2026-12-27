import { useEffect, useRef, useState, type ReactNode } from "react";
import { TYPE, type Product } from "../core/products";

const done = new Map<string, string>(), running = new Map<string, Promise<string | null>>();
/** Program açılırken bir kez: önceden hazırlanmış görselleri belleğe alır, böylece kartlar ilk karede dolu gelir. */
export async function warmImages() { for (const [k, v] of Object.entries((await window.uph?.cutLoad().catch(() => null)) ?? {})) done.set(k, v); }

/* Arka plan silme ayrı iş parçacığında yapılır; ekran takılmaz. Model yalnızca ilk sahneli fotoğrafta yüklenir. */
let worker: Worker | null = null, turn = 0; const waiting = new Map<number, (r: { data?: string | null; next?: boolean }) => void>();
function photoWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("../core/photo.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = async (e: MessageEvent) => {
    if (e.data.model) { const m = await window.uph?.photoModel().catch(() => null); worker!.postMessage({ model: m ?? null }); return; }
    waiting.get(e.data.id)?.(e.data);
  };
  worker.onerror = (e) => { console.error("Fotoğraf işleyici:", e.message); worker?.terminate(); worker = null; for (const f of waiting.values()) f({ data: null }); };
  return worker;
}
/** Adaylar sırayla verilir; ilk temiz olan yeterse kalanlar hiç indirilmez. */
async function isolate(images: readonly string[], width: number, audio: boolean): Promise<string | null> {
  const id = ++turn, w = photoWorker(); let at = 0, sent = 0;
  return new Promise((resolve) => {
    const step = async () => { let raw: string | null | undefined = null; while (at < images.length && !raw) raw = await window.uph?.productImage(images[at++]!, width).catch(() => null); if (raw) { sent++; w.postMessage({ id, raw, audio }); } else if (sent) w.postMessage({ id, end: true, audio }); else { waiting.delete(id); resolve(null); } };
    waiting.set(id, (r) => { if (r.next) void step(); else { waiting.delete(id); resolve(r.data ?? null); } }); void step();
  });
}
async function load(product: Product, width: number): Promise<string | null> {
  const key = `${width}:${product.image}`, hit = done.get(key); if (hit) { void window.uph?.cutSave(key).catch(() => undefined); return hit; }
  const busy = running.get(key); if (busy) return busy;
  const job = (async (): Promise<string | null> => {
    const data: string | null | undefined = (await window.uph?.cutGet(key).catch(() => null)) ?? (await isolate([product.image, ...(product.more ?? [])], width, TYPE.audio!.test(product.type)).then((d) => { if (d) void window.uph?.cutSave(key, d).catch(() => undefined); return d; }));
    if (data) done.set(key, data); return data ?? null;
  })().finally(() => running.delete(key));
  running.set(key, job); return job;
}
/** Görsel bir kez diske indirilir; sonraki açılışlarda internet gerekmez. */
export function ShopImage({ product, width, className, fallback, none }: { product: Product; width: number; className: string; fallback: ReactNode; /** Temiz fotoğrafı olmayan üründe gösterilir. */ none?: ReactNode }) {
  const [src, setSrc] = useState<string | null | undefined>(() => done.get(`${width}:${product.image}`)), box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let live = true; setSrc(done.get(`${width}:${product.image}`));
    const seen = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; seen.disconnect(); void load(product, width).then((v) => { if (live) setSrc(v); }); }, { rootMargin: "500px" });
    seen.observe(box.current!); return () => { live = false; seen.disconnect(); };
  }, [product.image, width]);
  return <span ref={box} className="block h-full w-full">{src ? <img src={src} decoding="sync" alt={product.title} className={className} onError={() => setSrc(null)} /> : src === null ? none ?? fallback : fallback}</span>;
}
