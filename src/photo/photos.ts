import { isType, type Product } from "../shared/products";
import { tryCall } from "../state/desktop";
import { saved } from "../state/storage";
import type { FromWorker, ToWorker } from "./messages";

/*
 * Ürün fotoğrafları: bir kez iner, arka planı silinir ve diskte saklanır; sonraki açılışlarda internet gerekmez.
 * Silme ayrı iş parçacıklarında yapılır, ekran takılmaz. Hızlı işçi hemen sonuç verir, ayrıntılı işçi zor
 * fotoğrafları arkada bir daha keser.
 */
interface Result {
  data: string | null;
  hard: boolean;
}
const FAILED: Result = { data: null, hard: false };

class Cutter {
  private worker: Worker | null = null;
  private turn = 0;
  private readonly waiting = new Map<number, { next: () => void; end: (r: Result) => void }>();
  /** Ayrıntılı model gerçekten indi mi? */
  detailed = false;
  constructor(private readonly fine: boolean) {}

  private send(worker: Worker, message: ToWorker): void {
    worker.postMessage(message);
  }
  private async giveModels(worker: Worker): Promise<void> {
    const models = await tryCall("photo:models", null, this.fine);
    if (this.fine) this.detailed = !!models?.fine;
    this.send(worker, { type: "models", models });
  }
  private start(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./photo.worker.ts", import.meta.url), { type: "module" });
    this.worker = worker;
    if (this.fine) this.send(worker, { type: "fine" });
    worker.addEventListener("message", ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === "need-models") void this.giveModels(worker);
      else if (data.type === "next") this.waiting.get(data.id)?.next();
      else this.waiting.get(data.id)?.end({ data: data.data, hard: data.hard });
    });
    worker.addEventListener("error", (e) => {
      console.error("Fotoğraf işleyici:", e.message);
      worker.terminate();
      if (this.worker === worker) this.worker = null;
      for (const job of this.waiting.values()) job.end(FAILED);
    });
    return worker;
  }
  /** Adaylar sırayla verilir; ilk temiz olan yeterse kalanlar hiç indirilmez. */
  cut(images: readonly string[], width: number, audio: boolean): Promise<Result> {
    const id = ++this.turn;
    const worker = this.start();
    let at = 0;
    let sent = 0;
    return new Promise((resolve) => {
      const end = (result: Result): void => {
        this.waiting.delete(id);
        resolve(result);
      };
      const step = async (): Promise<void> => {
        let raw: string | null = null;
        while (!raw) {
          const url = images[at++];
          if (url === undefined) break;
          raw = await tryCall("products:image", null, url, width);
        }
        if (raw) {
          sent++;
          this.send(worker, { type: "photo", id, raw, audio });
        } else if (sent) {
          this.send(worker, { type: "end", id, audio });
        } else {
          end(FAILED);
        }
      };
      this.waiting.set(id, { next: () => void step(), end });
      void step();
    });
  }
}
const quick = new Cutter(false);
const fine = new Cutter(true);

/* Hiçbir fotoğrafı temiz çıkmayan ürün iki hafta boyunca yeniden denenmez; yoksa her açılışta işlemci boşuna yorulur. */
const WAIT = 14 * 86_400_000;
const REMEMBER = 1500;
const hopeless = new Map(Object.entries(saved.hopeless.get()).filter(([, at]) => Date.now() - at < WAIT));
function giveUp(key: string): void {
  hopeless.set(key, Date.now());
  saved.hopeless.set(Object.fromEntries([...hopeless].slice(-REMEMBER)));
}

const ready = new Map<string, string>();
const running = new Map<string, Promise<string | null>>();
/** Hızlı sonucun yerine ayrıntılısı gelince haber verir. */
const improved = new EventTarget();
const keyOf = (p: Product, width: number): string => `${width}:${p.image}`;
const keep = (key: string, data?: string): void => void tryCall("cut:save", undefined, key, data);

/** Program açılırken bir kez: önceden hazırlanmış görselleri belleğe alır, böylece kartlar ilk karede dolu gelir. */
export async function warmPhotos(): Promise<void> {
  for (const [key, data] of Object.entries(await tryCall("cut:load", {}))) ready.set(key, data);
}
export const readyPhoto = (p: Product, width: number): string | undefined => ready.get(keyOf(p, width));
export function onBetterPhoto(p: Product, width: number, listener: () => void): () => void {
  const key = keyOf(p, width);
  improved.addEventListener(key, listener);
  return () => improved.removeEventListener(key, listener);
}

/* Ayrıntılı işler tek tek yapılır; son istenen (ekranda görünen) öne geçer. */
const line: (() => Promise<void>)[] = [];
let working = false;
async function refine(job: () => Promise<void>): Promise<void> {
  line.push(job);
  if (working) return;
  working = true;
  for (let next = line.pop(); next; next = line.pop()) await next().catch(() => undefined);
  working = false;
}
async function prepare(product: Product, width: number, key: string): Promise<string | null> {
  const old = await tryCall("cut:get", null, key);
  if (old) {
    ready.set(key, old);
    return old;
  }
  if (hopeless.has(key)) return null;
  const images = [product.image, ...(product.more ?? [])];
  const audio = isType("audio", product.type);
  const first = await quick.cut(images, width, audio);
  if (first.data) ready.set(key, first.data);
  if (!first.hard) {
    if (first.data) keep(key, first.data);
    return first.data;
  }
  // Zor fotoğraf: hızlı sonuç hemen görünür, ayrıntılısı gelince yerine geçer. Ayrıntılı model de çıkaramazsa hızlısı kalır.
  void refine(async () => {
    const better = (await fine.cut(images, width, audio)).data ?? first.data;
    if (!better) {
      if (fine.detailed) giveUp(key);
      return;
    }
    keep(key, better);
    if (better === first.data) return;
    ready.set(key, better);
    improved.dispatchEvent(new Event(key));
  });
  return first.data;
}
export function loadPhoto(product: Product, width: number): Promise<string | null> {
  const key = keyOf(product, width);
  const hit = ready.get(key);
  if (hit) {
    keep(key);
    return Promise.resolve(hit);
  }
  const busy = running.get(key);
  if (busy) return busy;
  const job = prepare(product, width, key).finally(() => running.delete(key));
  running.set(key, job);
  return job;
}
