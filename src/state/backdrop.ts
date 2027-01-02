import { errorText, PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import { notify } from "./hub";
import { trouble } from "./log";
import { saved } from "./storage";

/*
 * Uygulamanın arka planı: kullanıcının seçtiği fotoğraf. Yalnızca bu bilgisayarda (IndexedDB) durur, hiçbir yere gönderilmez.
 * Küçültülmüş bir kopyası saklanır: asıl dosya silinse de arka plan kalır ve büyük fotoğraf uygulamayı ağırlaştırmaz.
 */
const LONGEST = 2560;
const MAX_FILE = 60_000_000;
const QUALITY = 0.88;
const STORE = "photo";
const KEY = "backdrop";

/** En uzun kenarı sınırı aşmayan ölçü; küçük fotoğraf büyütülmez. */
export function fitSize(width: number, height: number, longest = LONGEST): { width: number; height: number } {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const ask = indexedDB.open("uph.arkaplan", 1);
    ask.addEventListener("upgradeneeded", () => ask.result.createObjectStore(STORE));
    ask.addEventListener("success", () => resolve(ask.result));
    ask.addEventListener("error", () => reject(ask.error ?? new Error("IndexedDB")));
  });
}
async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const job = db.transaction(STORE, mode);
      const ask = work(job.objectStore(STORE));
      job.addEventListener("complete", () => resolve(ask.result));
      job.addEventListener("abort", () => reject(job.error ?? new Error("IndexedDB")));
    });
  } finally {
    db.close();
  }
}

let url: string | null = null;
const root = (): HTMLElement => document.documentElement;
function paint(photo: Blob | null): void {
  if (url) URL.revokeObjectURL(url);
  url = photo && URL.createObjectURL(photo);
  if (url) {
    root().dataset.backdrop = "on";
    root().style.setProperty("--backdrop", `url("${url}")`);
  } else {
    delete root().dataset.backdrop;
    root().style.removeProperty("--backdrop");
  }
}
export const hasBackdrop = (): boolean => url !== null;
/** Fotoğrafın ne kadar belirgin görüneceği, yüzde. Sürüklerken yalnızca ekranda değişir, bırakınca saklanır. */
export const showStrength = (percent: number): void => root().style.setProperty("--backdrop-strength", String(percent / 100));
export function setStrength(percent: number): void {
  saved.backdrop.set(percent);
  showStrength(percent);
}

async function shrink(file: File): Promise<Blob> {
  if (file.size > MAX_FILE) throw new PlainError(tx("Bu fotoğraf çok büyük. Daha küçük bir tane seç."));
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch (cause) {
    throw new PlainError(tx("Bu dosya fotoğraf olarak açılamadı. JPG, PNG veya WebP seç."), { cause });
  }
  const { width, height } = fitSize(image.width, image.height);
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("canvas");
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, 0, 0, width, height);
  image.close();
  return canvas.convertToBlob({ type: "image/webp", quality: QUALITY });
}
/** Hata olursa eski arka plan kalır ve nedeni ekranda yazar. */
async function attempt(work: () => Promise<void>, failed: string): Promise<void> {
  try {
    await work();
  } catch (e) {
    if (!(e instanceof PlainError)) trouble("Arka plan", errorText(e));
    notify(e instanceof PlainError ? e.message : failed, "bad");
  }
}
export const setBackdrop = (file: File): Promise<void> =>
  attempt(async () => {
    const photo = await shrink(file);
    await inStore("readwrite", (s) => s.put(photo, KEY));
    paint(photo);
  }, tx("Arka plan kaydedilemedi."));
export const clearBackdrop = (): Promise<void> =>
  attempt(async () => {
    await inStore("readwrite", (s) => s.delete(KEY));
    paint(null);
  }, tx("Arka plan kaldırılamadı."));
export async function startBackdrop(): Promise<void> {
  showStrength(saved.backdrop.get());
  try {
    const photo: unknown = await inStore("readonly", (s) => s.get(KEY) as IDBRequest<unknown>);
    if (photo instanceof Blob) paint(photo);
  } catch (e) {
    trouble("Arka plan", errorText(e));
  }
}
