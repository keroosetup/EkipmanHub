import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { cutBackground } from "/home/claude/uph/src/core/cutout"; import { onlyProduct, paleRim, score, smoothEdge } from "/home/claude/uph/src/core/isolate";
const D = "/home/claude/bg/yr/";
for (const f of readdirSync(D).filter((f) => f.endsWith(".big"))) { const [, w, h] = /_(\d+)x(\d+)/.exec(f)!.map(Number) as [number, number, number], px = new Uint8ClampedArray(readFileSync(D + f)), audio = /iem|kul/.test(f), t = Date.now();
  const c = cutBackground(px, w, h, audio), s = onlyProduct(px, w, h, audio ? 0.12 : 0.3); console.log(f, c, Date.now() - t + "ms", "solgun", paleRim(px, w, h).toFixed(2), score(s, c).toFixed(2), JSON.stringify(s)); writeFileSync(D + f + ".out", px); const t2 = Date.now(); smoothEdge(px, w, h); console.log("kenar", Date.now() - t2); writeFileSync(D + f + ".yeni", px); }
