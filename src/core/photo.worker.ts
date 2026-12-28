import * as ort from "onnxruntime-web/wasm";
import { contentBox } from "./contentBox";
import { cutBackground } from "./cutout";
import { choose, cleanRim, dropPale, dropSpecks, FINE, fitMask, NET, onlyProduct, paleRim, settle, smoothEdge, toFine, toInput, unsure, type Guess, type Shape } from "./isolate";

const post = (m: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
interface Shot { data: ImageData; px: Uint8ClampedArray; shape: Shape | null; clean: boolean; /** Mağaza zaten arkasız vermiş: kenarına dokunulmaz. */ own?: boolean }
interface Models { net: Uint8Array; fine?: Uint8Array; wasm: Uint8Array }
const jobs = new Map<number, Shot[]>();
/* Aynı dosya iki işçide çalışır: biri hızlı modelle hemen sonuç verir, öteki (fine) zor fotoğrafları ayrıntılı modelle arkada düzeltir. */
let fineOnly = false, model: Promise<{ quick: ort.InferenceSession; fine: ort.InferenceSession | null } | null> | null = null, gotModel: (m: Models | null) => void = () => {};
const sessions = () => (model ??= new Promise<Models | null>((r) => { gotModel = r; post({ model: true }); }).then(async (m) => {
  if (!m) return null; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = m.wasm.slice().buffer as ArrayBuffer; return { quick: await ort.InferenceSession.create(m.net), fine: m.fine ? await ort.InferenceSession.create(m.fine) : null };
}).catch((e) => { console.error("Model açılamadı:", String(e)); return null; }));

async function pixels(url: string): Promise<ImageData> {
  const at = url.indexOf(","), raw = atob(url.slice(at + 1)), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
  const img = await createImageBitmap(new Blob([b], { type: url.slice(5, url.indexOf(";")) })), c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height);
}
const canvas = (d: ImageData) => { const c = new OffscreenCanvas(d.width, d.height); c.getContext("2d")!.putImageData(d, 0, 0); return c; };
/** Bundan düşük puan: fotoğrafta ayrılabilecek bir ürün yok (yalnızca yazı ve kolaj). */
const WORST = -0.7;
const share = (audio: boolean) => (audio ? 0.12 : 0.3);
/** Zemini düz ya da zaten saydam olan fotoğraf. */
function simple(d: ImageData, audio: boolean): Shot {
  const { width: w, height: h } = d, px = new Uint8ClampedArray(d.data); let clear = 0;
  for (const i of [0, w - 1, (h - 1) * w, w * h - 1]) if (px[i * 4 + 3]! < 12) clear++;
  const clean = cutBackground(px, w, h, audio) || clear >= 3; return { data: d, px, clean, own: clear >= 3, shape: clean ? onlyProduct(px, w, h, share(audio)) : null };
}
/** Modelin maskesi, fotoğrafın kenarlarına oturtulmuş olarak. */
async function mask(d: ImageData, fine = false): Promise<Guess | null> {
  const s = (await sessions())?.[fine ? "fine" : "quick"]; if (!s) return null; const { width: w, height: h } = d, size = fine ? FINE : NET;
  const n = new OffscreenCanvas(size, size), g = n.getContext("2d")!; g.imageSmoothingQuality = "high"; g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.drawImage(canvas(d), 0, 0, size, size);
  const px = g.getImageData(0, 0, size, size).data, r = await s.run({ [s.inputNames[0]!]: new ort.Tensor("float32", fine ? toFine(px) : toInput(px), [1, 3, size, size]) }); const m = r[s.outputNames[0]!]!.data as Float32Array; return { a: fitMask(m, d.data, w, h, size), doubt: unsure(m) };
}
/** Model emin değilse null: bozuk kesilmiş ürün göstermektense fotoğraf gösterilmez. */
async function deep(d: ImageData, audio: boolean): Promise<Shot | null> {
  const m = await mask(d), a = m && settle(m, fineOnly ? await mask(d, true) : null); if (!a) return null; const { width: w, height: h } = d, px = new Uint8ClampedArray(d.data);
  for (let i = 0; i < a.length; i++) px[i * 4 + 3] = Math.min(px[i * 4 + 3]!, a[i]! * 255);
  // Kulaklığın bandı ve kablosu boşluk bırakır, orada iç doldurulmaz.
  const shape = onlyProduct(px, w, h, share(audio), !audio); if (!audio && shape.parts > 2) return null; cleanRim(px, w, h); return { data: d, px, clean: false, shape };
}
/** Düz zeminden ayrılmış ama kenarında soluk bölge kalmış fotoğrafı modele danışarak bitirir. */
async function polish(s: Shot, audio: boolean) {
  const { width: w, height: h } = s.data; // Beyaz ince kablo da soluktur: kulaklıkta bu adım kabloyu yer, halkanın içini doldurur.
  if (audio || !s.clean || paleRim(s.px, w, h) < 0.12) return;
  const a = (await mask(s.data))?.a, px = new Uint8ClampedArray(s.px); if (!a || !dropPale(px, a, s.data.data)) return;
  const shape = onlyProduct(px, w, h, share(audio)); if (!shape.area || shape.parts > (s.shape?.parts ?? 1) || shape.area < (s.shape?.area ?? 0) * 0.6) return;
  cleanRim(px, w, h); s.px = px; s.shape = shape;
}
async function output(s: Shot): Promise<string> {
  const { width: w, height: h } = s.data, b = contentBox(s.px, w, h, !!s.shape) ?? { x: 0, y: 0, w, h }, o = new OffscreenCanvas(b.w, b.h);
  o.getContext("2d")!.drawImage(canvas(new ImageData(s.px as Uint8ClampedArray<ArrayBuffer>, w, h)), -b.x, -b.y);
  const bytes = new Uint8Array(await (await o.convertToBlob({ type: "image/webp", quality: 0.95 })).arrayBuffer()); let t = ""; for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:image/webp;base64,${btoa(t)}`;
}
const done = async (s: Shot, audio: boolean) => { await polish(s, audio).catch((e) => console.error("Son temizlik:", String(e))); if (audio && s.clean && !s.own) dropSpecks(s.px, s.data.width, s.data.height); if (!s.own) smoothEdge(s.px, s.data.width, s.data.height); return output(s); };
async function finish(id: number, audio: boolean) {
  const shots = jobs.get(id); jobs.delete(id); if (!shots?.length) { post({ id, data: null }); return; } let best = choose(shots, 0.3);
  // hard: fotoğrafın zemini düz değil; ayrıntılı model daha iyisini çıkarabilir.
  const hard = !best;
  if (!best) { const all = [...shots]; for (const s of shots) { const d = await deep(s.data, audio); if (d?.shape) all.push(d); } best = choose(all, WORST); }
  if (fineOnly && best?.clean) best = null; post({ id, hard, data: best && await done(best, audio) });
}
let queue: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent) => {
  const m = e.data as { start?: "fine"; model?: Models | null; id: number; raw?: string; end?: boolean; audio: boolean };
  if (m.start) { fineOnly = true; return; }
  if (m.model !== undefined) { gotModel(m.model); return; }
  queue = queue.then(async () => {
    if (m.end) return finish(m.id, m.audio);
    const list = jobs.get(m.id) ?? jobs.set(m.id, []).get(m.id)!, s = simple(await pixels(m.raw!), m.audio); list.push(s);
    // Bu fotoğraf tek başına yeterince temizse diğerlerine bakılmaz.
    if (!fineOnly && choose([s], 0.75)) { jobs.delete(m.id); post({ id: m.id, data: await done(s, m.audio) }); } else post({ id: m.id, next: true });
  }).catch((err) => { console.error("Fotoğraf:", String(err)); if (m.end) { jobs.delete(m.id); post({ id: m.id, data: null }); } else post({ id: m.id, next: true }); });
};
