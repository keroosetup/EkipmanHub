// VIA klavye listesinden (github.com/the-via/keyboards, GPL-3.0) katalogdaki markaların USB kimliklerini çıkarır: node scripts/via.mjs <klon> → src/core/via.json
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"; import path from "node:path";
const root = process.argv[2], T = {}, IDS = JSON.parse(readFileSync("src/core/ids.json", "utf8"));
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => { const p = path.join(d, e.name); return e.isDirectory() ? walk(p) : p.endsWith(".json") ? [p] : []; });
const RULES = [["drop", (v, n) => v === 0x359b || /^drop /i.test(n)], ["durgod", (v) => v === 0xd60d], ["feker", (_, n) => /^(feker|ik75)/i.test(n)], ["geonworks", (_, n) => /^geon/i.test(n)], ["kbdcraft", (v) => v === 0x586a], ["kbdfans", (v) => v === 0x4b42], ["meletrix", (_, n) => /^zoom ?\d/i.test(n)], ["owlab", (v) => v === 0x4f53], ["skyloong", (_, n) => /^skyloong/i.test(n)], ["akko", (_, n) => /^akko/i.test(n)], ["monsgeek", (_, n) => /^monsgeek/i.test(n)], ["redragon", (_, n) => /^redragon/i.test(n)]];
for (const d of ["v3", "src"]) if (existsSync(path.join(root, d))) for (const f of walk(path.join(root, d))) {
  let j; try { j = JSON.parse(readFileSync(f, "utf8")); } catch { continue; }
  const v = Number(j.vendorId), p = Number(j.productId), n = typeof j.name === "string" ? j.name.replaceAll("_", " ").trim() : ""; if (!v || !p || !n) continue;
  const brand = RULES.find((r) => r[1](v, n))?.[0], k = [v, p].map((x) => x.toString(16).padStart(4, "0")).join(":"); if (brand && !IDS[k] && !T[k]) T[k] = [brand, "k", n];
}
writeFileSync("src/core/via.json", "{\n" + Object.entries(T).sort().map(([k, x]) => `${JSON.stringify(k)}:${JSON.stringify(x)}`).join(",\n") + "\n}\n");
const c = {}; for (const x of Object.values(T)) c[x[0]] = (c[x[0]] ?? 0) + 1; console.log(c);
