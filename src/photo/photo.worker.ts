import * as ort from "onnxruntime-web/wasm";
import type { PhotoModels } from "../shared/api";
import { contentBox } from "./content-box";
import { cutBackground } from "./cutout";
import { cleanRim, dropPale, dropSpecks, paleRim, smoothEdge } from "./edges";
import { choose, FINE, fitMask, NET, onlyProduct, settle, toFine, toInput, unsure, type Guess, type Shape } from "./isolate";
import type { FromWorker, ToWorker } from "./messages";

const post = (message: FromWorker): void => (self as unknown as { postMessage(m: FromWorker): void }).postMessage(message);
interface Shot {
  data: ImageData;
  px: Uint8ClampedArray<ArrayBuffer>;
  shape: Shape | null;
  /** Düz zeminden ayrılmış. */
  clean: boolean;
  /** Mağaza zaten arkasız vermiş: kenarına dokunulmaz. */
  own: boolean;
}
/** Bundan düşük puan: fotoğrafta ayrılabilecek bir ürün yok (yalnızca yazı ve kolaj). */
const WORST = -0.7;
const GOOD = 0.3;
const PERFECT = 0.75;
/** Kulaklıkta küçük parçalar da ürünündür (kablo, ikinci tek). */
const shareOf = (audio: boolean): number => (audio ? 0.12 : 0.3);

/* ---- Modeller: ilk zor fotoğrafta istenir ---- */
interface Sessions {
  quick: ort.InferenceSession;
  fine: ort.InferenceSession | null;
}
let fineOnly = false;
let arrived: (models: PhotoModels | null) => void = () => undefined;
let sessions: Promise<Sessions | null> | null = null;
async function openModels(): Promise<Sessions | null> {
  const models = await new Promise<PhotoModels | null>((resolve) => {
    arrived = resolve;
    post({ type: "need-models" });
  });
  if (!models) return null;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = models.wasm.slice().buffer as ArrayBuffer;
  return { quick: await ort.InferenceSession.create(models.net), fine: models.fine ? await ort.InferenceSession.create(models.fine) : null };
}
const getSessions = (): Promise<Sessions | null> =>
  (sessions ??= openModels().catch((e: unknown) => {
    console.error("Model açılamadı:", String(e));
    return null;
  }));

/* ---- Resim ---- */
function drawing(width: number, height: number): { canvas: OffscreenCanvas; g: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("Çizim alanı açılamadı");
  return { canvas, g };
}
async function pixels(url: string): Promise<ImageData> {
  const comma = url.indexOf(",");
  const raw = atob(url.slice(comma + 1));
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: url.slice(5, url.indexOf(";")) }));
  const { g } = drawing(image.width, image.height);
  g.drawImage(image, 0, 0);
  const data = g.getImageData(0, 0, image.width, image.height);
  image.close();
  return data;
}
function toCanvas(data: ImageData): OffscreenCanvas {
  const { canvas, g } = drawing(data.width, data.height);
  g.putImageData(data, 0, 0);
  return canvas;
}

/** Zemini düz ya da zaten saydam olan fotoğraf. */
function simple(data: ImageData, audio: boolean): Shot {
  const { width: w, height: h } = data;
  const px = new Uint8ClampedArray(data.data);
  const corners = [0, w - 1, (h - 1) * w, w * h - 1].filter((p) => px[p * 4 + 3]! < 12).length;
  const own = corners >= 3;
  const clean = cutBackground(px, w, h, audio) || own;
  return { data, px, clean, own, shape: clean ? onlyProduct(px, w, h, shareOf(audio)) : null };
}
/** Modelin maskesi, fotoğrafın kenarlarına oturtulmuş olarak. */
async function mask(data: ImageData, fine: boolean): Promise<Guess | null> {
  const session = (await getSessions())?.[fine ? "fine" : "quick"];
  const input = session?.inputNames[0];
  const output = session?.outputNames[0];
  if (!session || !input || !output) return null;
  const size = fine ? FINE : NET;
  const { g } = drawing(size, size);
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, size, size);
  g.drawImage(toCanvas(data), 0, 0, size, size);
  const px = g.getImageData(0, 0, size, size).data;
  const result = await session.run({ [input]: new ort.Tensor("float32", fine ? toFine(px) : toInput(px), [1, 3, size, size]) });
  const raw = result[output]?.data as Float32Array | undefined;
  return raw ? { a: fitMask(raw, data.data, data.width, data.height, size), doubt: unsure(raw) } : null;
}
/** Model emin değilse null: bozuk kesilmiş ürün göstermektense fotoğraf gösterilmez. */
async function deep(data: ImageData, audio: boolean): Promise<Shot | null> {
  const quick = await mask(data, false);
  const alpha = quick && settle(quick, fineOnly ? await mask(data, true) : null);
  if (!alpha) return null;
  const { width: w, height: h } = data;
  const px = new Uint8ClampedArray(data.data);
  for (let p = 0; p < alpha.length; p++) px[p * 4 + 3] = Math.min(px[p * 4 + 3]!, alpha[p]! * 255);
  // Kulaklığın bandı ve kablosu boşluk bırakır, orada iç doldurulmaz.
  const shape = onlyProduct(px, w, h, shareOf(audio), !audio);
  if (!audio && shape.parts > 2) return null;
  cleanRim(px, w, h);
  return { data, px, clean: false, own: false, shape };
}
/** Düz zeminden ayrılmış ama kenarında soluk bölge kalmış fotoğrafı modele danışarak bitirir. */
async function polish(shot: Shot, audio: boolean): Promise<void> {
  const { width: w, height: h } = shot.data;
  // Beyaz ince kablo da soluktur: kulaklıkta bu adım kabloyu yer, halkanın içini doldurur.
  if (audio || !shot.clean || paleRim(shot.px, w, h) < 0.12) return;
  const alpha = (await mask(shot.data, false))?.a;
  const px = new Uint8ClampedArray(shot.px);
  if (!alpha || !dropPale(px, alpha, shot.data.data)) return;
  const shape = onlyProduct(px, w, h, shareOf(audio));
  if (!shape.area || shape.parts > (shot.shape?.parts ?? 1) || shape.area < (shot.shape?.area ?? 0) * 0.6) return;
  cleanRim(px, w, h);
  shot.px = px;
  shot.shape = shape;
}
async function encode(shot: Shot): Promise<string> {
  const { width: w, height: h } = shot.data;
  const box = contentBox(shot.px, w, h, !!shot.shape) ?? { x: 0, y: 0, w, h };
  const { canvas, g } = drawing(box.w, box.h);
  g.drawImage(toCanvas(new ImageData(shot.px, w, h)), -box.x, -box.y);
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/webp", quality: 0.95 })).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:image/webp;base64,${btoa(text)}`;
}
async function complete(shot: Shot, audio: boolean): Promise<string> {
  const { width: w, height: h } = shot.data;
  await polish(shot, audio).catch((e: unknown) => console.error("Son temizlik:", String(e)));
  if (audio && shot.clean && !shot.own) dropSpecks(shot.px, w, h);
  if (!shot.own) smoothEdge(shot.px, w, h);
  return encode(shot);
}

/* ---- İşler: her ürünün fotoğrafları sırayla gelir ---- */
const jobs = new Map<number, Shot[]>();
async function finish(id: number, audio: boolean): Promise<void> {
  const shots = jobs.get(id) ?? [];
  jobs.delete(id);
  let best = choose(shots, GOOD);
  const hard = shots.length > 0 && !best;
  if (hard) {
    const all = [...shots];
    for (const shot of shots) {
      const cut = await deep(shot.data, audio);
      if (cut) all.push(cut);
    }
    best = choose(all, WORST);
  }
  // Düz zeminli sonucu hızlı işçi zaten vermiştir.
  if (fineOnly && best?.clean) best = null;
  post({ type: "done", id, hard, data: best && (await complete(best, audio)) });
}
async function addPhoto(id: number, raw: string, audio: boolean): Promise<void> {
  const shot = simple(await pixels(raw), audio);
  // Bu fotoğraf tek başına yeterince temizse diğerlerine bakılmaz.
  if (!fineOnly && choose([shot], PERFECT)) {
    jobs.delete(id);
    post({ type: "done", id, hard: false, data: await complete(shot, audio) });
    return;
  }
  jobs.set(id, [...(jobs.get(id) ?? []), shot]);
  post({ type: "next", id });
}
let line: Promise<void> = Promise.resolve();
self.addEventListener("message", (e: MessageEvent<ToWorker>) => {
  const message = e.data;
  if (message.type === "fine") {
    fineOnly = true;
  } else if (message.type === "models") {
    arrived(message.models);
  } else {
    const { id, audio } = message;
    line = line
      .then(() => (message.type === "end" ? finish(id, audio) : addPhoto(id, message.raw, audio)))
      .catch((err: unknown) => {
        console.error("Fotoğraf:", String(err));
        if (message.type === "photo") {
          post({ type: "next", id });
          return;
        }
        jobs.delete(id);
        post({ type: "done", id, hard: false, data: null });
      });
  }
});
