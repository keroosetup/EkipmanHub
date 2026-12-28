import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";

/** Ayrıntılı arka plan modeli (ISNet, 39 MB). Kurulumu büyütmesin diye ilk zor fotoğrafta bir kez iner; özeti tutmayan dosya kullanılmaz. */
export const MODEL = { url: "https://raw.githubusercontent.com/keroosetup/EkipmanHub/main/docs/model/isnet-1.onnx.gz", file: "isnet-1.onnx.gz", sha256: "e6b2120fb0029fa0bff11b6b00a119362c1ae85206370c91c1c85e11a9167f0a" };
type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;
const good = (b: Buffer, want: string) => createHash("sha256").update(b).digest("hex") === want;
let job: Promise<Buffer | null> | null = null;
/** İnternet yoksa null; bir sonraki açılışta yeniden denenir. */
export function fineModel(dir: string, get: Fetch, model = MODEL): Promise<Buffer | null> {
  return (job ??= (async () => {
    const at = path.join(dir, "model"), file = path.join(at, model.file); let raw: Buffer | null = await readFile(file).catch(() => null);
    if (raw && !good(raw, model.sha256)) { await rm(file, { force: true }); raw = null; }
    if (!raw) {
      const r = await get(model.url, { signal: AbortSignal.timeout(15 * 60000) }); if (!r.ok) throw new Error(String(r.status));
      raw = Buffer.from(await r.arrayBuffer()); if (!good(raw, model.sha256)) throw new Error("özet tutmuyor");
      await mkdir(at, { recursive: true }); await writeFile(`${file}.yeni`, raw); await rename(`${file}.yeni`, file);
    }
    return promisify(gunzip)(raw) as Promise<Buffer>;
  })().catch((e) => { console.error("Fotoğraf modeli:", String(e)); return null; }));
}
export const forget = () => { job = null; };
