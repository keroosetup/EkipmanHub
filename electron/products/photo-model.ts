import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import type { PhotoModels } from "../../src/shared/api";
import { errorText } from "../../src/shared/errors";
import { sha256 } from "../update/release";
import type { Fetch } from "./shop-list";

/** Ayrıntılı arka plan modeli (ISNet, 39 MB). Kurulumu büyütmesin diye ilk zor fotoğrafta bir kez iner; özeti tutmayan dosya kullanılmaz. */
export const FINE_MODEL = {
  url: "https://raw.githubusercontent.com/keroosetup/EkipmanHub/main/docs/model/isnet-1.onnx.gz",
  file: "isnet-1.onnx.gz",
  sha256: "e6b2120fb0029fa0bff11b6b00a119362c1ae85206370c91c1c85e11a9167f0a",
};
const TIME_LIMIT = 15 * 60_000;
const unpack = promisify(gunzip);

async function fetchModel(dir: string, get: Fetch, model: typeof FINE_MODEL): Promise<Uint8Array> {
  const folder = path.join(dir, "model");
  const file = path.join(folder, model.file);
  const old = await readFile(file).catch(() => null);
  if (old && sha256(old) === model.sha256) return unpack(old);
  if (old) await rm(file, { force: true });
  const r = await get(model.url, { signal: AbortSignal.timeout(TIME_LIMIT) });
  if (!r.ok) throw new Error(String(r.status));
  const packed = Buffer.from(await r.arrayBuffer());
  if (sha256(packed) !== model.sha256) throw new Error("özet tutmuyor");
  await mkdir(folder, { recursive: true });
  await writeFile(`${file}.yeni`, packed);
  await rename(`${file}.yeni`, file);
  return unpack(packed);
}
let job: Promise<Uint8Array | null> | null = null;
/** İnternet yoksa null; bir sonraki açılışta yeniden denenir. */
export function fineModel(dir: string, get: Fetch, model = FINE_MODEL): Promise<Uint8Array | null> {
  job ??= fetchModel(dir, get, model).catch((e: unknown) => {
    console.error("Fotoğraf modeli:", errorText(e));
    return null;
  });
  return job;
}
/** Denetimler için: indirilmiş sayılan model unutulur. */
export const forgetModel = (): void => {
  job = null;
};

/** app: programın dosyaları (dist klasörünün üstü), dir: indirilenlerin durduğu yer. */
export async function photoModels(app: string, dir: string, get: Fetch, wantFine: boolean): Promise<PhotoModels | null> {
  const assets = path.join(app, "dist", "assets");
  const engine = (await readdir(assets)).find((name) => /^ort-wasm.*\.wasm$/.test(name));
  if (!engine) return null;
  const fine = wantFine ? await fineModel(dir, get) : null;
  if (wantFine && !fine) return null;
  const [net, wasm] = await Promise.all([readFile(path.join(app, "dist", "model", "u2netp.onnx")), readFile(path.join(assets, engine))]);
  return { net, wasm, ...(fine ? { fine } : {}) };
}
