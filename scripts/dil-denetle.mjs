// Kodda geçen bütün metinlerin İngilizcesi var mı: node scripts/dil-denetle.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
const walk = (d) => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? (f === "vendor" ? [] : walk(p)) : /\.tsx?$/.test(p) ? [p] : []; });
export function keys() { const s = new Set(); for (const f of [...walk("src"), ...walk("electron")]) for (const m of readFileSync(f, "utf8").matchAll(/\btx\(("(?:[^"\\]|\\.)*")/g)) s.add(JSON.parse(m[1])); return [...s]; }
if (process.argv[1]?.endsWith("dil-denetle.mjs")) { const en = JSON.parse(readFileSync("src/core/en.json", "utf8")); console.log(keys().filter((k) => !(k in en)).map((k) => JSON.stringify(k)).join("\n")); }
