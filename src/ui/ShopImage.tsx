import { useEffect, useRef, useState, type ReactNode } from "react";
import { TYPE, type Product } from "../core/products";

const done = new Map<string, string>(), running = new Map<string, Promise<string | null>>();
/** Program açılırken bir kez: önceden hazırlanmış görselleri belleğe alır, böylece kartlar ilk karede dolu gelir. */
export async function warmImages() { for (const [k, v] of Object.entries((await window.uph?.cutLoad().catch(() => null)) ?? {})) done.set(k, v); }

/* Arka plan silme ayrı iş parçacıklarında yapılır; ekran takılmaz. Hızlı işçi hemen sonuç verir, ayrıntılı işçi zor fotoğrafları arkada bir daha keser. */
/* Hiçbir fotoğrafı temiz çıkmayan ürün iki hafta boyunca yeniden denenmez; yoksa her açılışta işlemci boşuna yorulur. */
const NONE = "uph.fotosuz", WAIT = 14 * 864e5, hopeless = new Map<string, number>(); try { for (const [k, t] of Object.entries(JSON.parse(localStorage.getItem(NONE) ?? "{}") as Record<string, number>)) if (Date.now() - t < WAIT) hopeless.set(k, t); } catch { /* bozuk kayıt: baştan denenir */ }
const giveUp = (key: string) => { hopeless.set(key, Date.now()); try { localStorage.setItem(NONE, JSON.stringify(Object.fromEntries([...hopeless].slice(-1500)))); } catch { /* yer yok: yalnızca bu açılışta hatırlanır */ } };
let detailed = false;
type Answer = { data?: string | null; next?: boolean; hard?: boolean };
const helper = (fine: boolean) => {
  let worker: Worker | null = null, turn = 0; const waiting = new Map<number, (r: Answer) => void>();
  const get = (): Worker => {
    if (worker) return worker;
    const w = worker = new Worker(new URL("../core/photo.worker.ts", import.meta.url), { type: "module" }); if (fine) w.postMessage({ start: "fine" });
    w.onmessage = async (e: MessageEvent) => { if (e.data.model) { const model = (await window.uph?.photoModel(fine).catch(() => null)) ?? null; if (fine) detailed = !!model?.fine; w.postMessage({ model }); return; } waiting.get(e.data.id)?.(e.data); };
    w.onerror = (e) => { console.error("Fotoğraf işleyici:", e.message); w.terminate(); if (worker === w) worker = null; for (const f of [...waiting.values()]) f({ data: null }); };
    return w;
  };
  /** Adaylar sırayla verilir; ilk temiz olan yeterse kalanlar hiç indirilmez. */
  return (images: readonly string[], width: number, audio: boolean): Promise<{ data: string | null; hard: boolean }> => {
    const id = ++turn, w = get(); let at = 0, sent = 0;
    return new Promise((resolve) => {
      const end = (r: { data: string | null; hard: boolean }) => { waiting.delete(id); resolve(r); };
      const step = async () => { let raw: string | null | undefined = null; while (at < images.length && !raw) raw = await window.uph?.productImage(images[at++]!, width).catch(() => null); if (raw) { sent++; w.postMessage({ id, raw, audio }); } else if (sent) w.postMessage({ id, end: true, audio }); else end({ data: null, hard: false }); };
      waiting.set(id, (r) => { if (r.next) void step(); else end({ data: r.data ?? null, hard: !!r.hard }); }); void step();
    });
  };
};
const quick = helper(false), fine = helper(true), better = new EventTarget(), save = (key: string, data: string) => void window.uph?.cutSave(key, data).catch(() => undefined);
/* Ayrıntılı işler tek tek yapılır; son istenen (ekranda görünen) öne geçer. */
const line: (() => Promise<void>)[] = []; let working = false;
async function refine(job: () => Promise<void>) { line.push(job); if (working) return; working = true; while (line.length) await line.pop()!().catch(() => undefined); working = false; }
async function load(product: Product, width: number): Promise<string | null> {
  const key = `${width}:${product.image}`, hit = done.get(key); if (hit) { void window.uph?.cutSave(key).catch(() => undefined); return hit; }
  const busy = running.get(key); if (busy) return busy;
  const job = (async (): Promise<string | null> => {
    const old = await window.uph?.cutGet(key).catch(() => null); if (old) { done.set(key, old); return old; } if (hopeless.has(key)) return null;
    const images = [product.image, ...(product.more ?? [])], audio = TYPE.audio!.test(product.type), first = await quick(images, width, audio); if (first.data) done.set(key, first.data);
    if (!first.hard) { if (first.data) save(key, first.data); return first.data; }
    // Zor fotoğraf: hızlı sonuç hemen görünür, ayrıntılısı gelince yerine geçer. Ayrıntılı model de çıkaramazsa hızlısı kalır.
    void refine(async () => { const next = (await fine(images, width, audio)).data ?? first.data; if (!next) { if (detailed) giveUp(key); return; } save(key, next); if (next !== first.data) { done.set(key, next); better.dispatchEvent(new Event(key)); } });
    return first.data;
  })().finally(() => running.delete(key));
  running.set(key, job); return job;
}
/** Görsel bir kez diske indirilir; sonraki açılışlarda internet gerekmez. */
export function ShopImage({ product, width, className, fallback, none }: { product: Product; width: number; className: string; fallback: ReactNode; /** Temiz fotoğrafı olmayan üründe gösterilir. */ none?: ReactNode }) {
  const [src, setSrc] = useState<string | null | undefined>(() => done.get(`${width}:${product.image}`)), box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let live = true; setSrc(done.get(`${width}:${product.image}`));
    const seen = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; seen.disconnect(); void load(product, width).then((v) => { if (live) setSrc(v); }); }, { rootMargin: "500px" });
    const key = `${width}:${product.image}`, swap = () => { if (live) setSrc(done.get(key)); }; better.addEventListener(key, swap);
    seen.observe(box.current!); return () => { live = false; seen.disconnect(); better.removeEventListener(key, swap); };
  }, [product.image, width]);
  return <span ref={box} className="block h-full w-full">{src ? <img src={src} decoding="sync" alt={product.title} className={className} onError={() => setSrc(null)} /> : src === null ? none ?? fallback : fallback}</span>;
}
