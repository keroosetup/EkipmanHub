import * as ort from "onnxruntime-web/wasm"; import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { cleanRim, fitMask, NET, onlyProduct, score, toInput } from "/home/claude/uph/src/core/isolate"; import { cutBackground } from "/home/claude/uph/src/core/cutout";
const D = "/home/claude/bg/raw/"; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = readFileSync("/home/claude/uph/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm").buffer as ArrayBuffer;
(async () => { const s = await ort.InferenceSession.create(new Uint8Array(readFileSync("/home/claude/bg/u2netp.onnx")));
for (const f of readdirSync(D).filter((f) => f.endsWith(".big"))) { const [, w, h] = /_(\d+)x(\d+)/.exec(f)!.map(Number) as [number, number, number], raw = readFileSync(D + f), px = new Uint8ClampedArray(raw), cp = new Uint8ClampedArray(raw);
  const c = cutBackground(cp, w, h), cs = c ? onlyProduct(cp, w, h, 0.3) : null;
  const t = Date.now(), r = await s.run({ [s.inputNames[0]!]: new ort.Tensor("float32", toInput(new Uint8ClampedArray(readFileSync(D + f.replace(".big", ".net")))), [1, 3, NET, NET]) }), t1 = Date.now();
  const a = fitMask(r[s.outputNames[0]!]!.data as Float32Array, px, w, h); for (let i = 0; i < a.length; i++) px[i * 4 + 3] = a[i]! * 255; const sh = onlyProduct(px, w, h, 0.3, true); cleanRim(px, w, h);
  console.log(f, "ag", t1 - t, "ince", Date.now() - t1, JSON.stringify(sh), score(sh, false).toFixed(2), "duz", cs && JSON.stringify(cs) + score(cs, true).toFixed(2)); writeFileSync(D + f + ".out", px); if (cs) writeFileSync(D + f + ".cut", cp); } })();
