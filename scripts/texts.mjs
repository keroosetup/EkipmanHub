// Ekranda görünen bütün metinlerin İngilizcesi var mı? Eksik veya artık kullanılmayan metin varsa hata verir.
// node scripts/texts.mjs           denetler
// node scripts/texts.mjs --list    eksikleri JSON olarak yazar
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const DICTIONARY = "src/shared/data/en.json";
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) return name === "vendor" || name === "data" ? [] : walk(file);
    return /\.tsx?$/.test(name) ? [file] : [];
  });
const files = [...walk("src"), ...walk("electron")];
const STRING = String.raw`"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'`;
/** 'tek tırnaklı' metni de JSON gibi okur. */
function unquote(text) {
  if (text.startsWith('"')) return JSON.parse(text);
  return JSON.parse(`"${text.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"')}"`);
}
const used = new Map();
/** Sonradan tx() ile gösterilen sabit adlar (ışık modları, bölgeler, tuş görevleri): dosyada herhangi bir metin olarak geçmesi yeter. */
const strings = new Set();
for (const file of files) {
  const code = readFileSync(file, "utf8");
  for (const [, text] of code.matchAll(new RegExp(String.raw`\btx\(\s*(${STRING})`, "g"))) used.set(unquote(text), file);
  // tx(x ? "a" : "b") biçimi
  for (const [, body] of code.matchAll(/\btx\(([^()"']*(?<!\?)\?(?![?.])[^()]*)\)/g)) for (const [text] of body.matchAll(new RegExp(STRING, "g"))) used.set(unquote(text), file);
  for (const [text] of code.matchAll(new RegExp(STRING, "g"))) {
    try {
      strings.add(unquote(text));
    } catch {
      // Metin değil, düzenli ifade parçası.
    }
  }
}
for (const name of readdirSync("src/shared/data")) {
  if (name === "en.json") continue;
  const add = (x) => {
    if (typeof x === "string") strings.add(x);
    else if (x && typeof x === "object") Object.entries(x).forEach(([k, v]) => (strings.add(k), add(v)));
  };
  add(JSON.parse(readFileSync(`src/shared/data/${name}`, "utf8")));
}
const english = JSON.parse(readFileSync(DICTIONARY, "utf8"));
const missing = [...used.keys()].filter((k) => !(k in english));
const unused = Object.keys(english).filter((k) => !used.has(k) && !strings.has(k));
/** {0}, {1} iki dilde de aynı olmalı. */
const holes = (text) => [...new Set(text.match(/\{\d\}/g) ?? [])].sort().join();
const broken = Object.entries(english).filter(([tr, en]) => holes(tr) !== holes(en));
if (process.argv.includes("--where")) console.log(used.get(process.argv.at(-1)));
else if (process.argv.includes("--list")) {
  console.log(JSON.stringify({ missing, unused, broken }, null, 1));
} else if (missing.length || unused.length || broken.length) {
  for (const k of missing) console.error(`İngilizcesi yok (${used.get(k)}): ${JSON.stringify(k)}`);
  for (const k of unused) console.error(`Kullanılmıyor: ${JSON.stringify(k)}`);
  for (const [k] of broken) console.error(`Yer tutucular farklı: ${JSON.stringify(k)}`);
  process.exit(1);
} else console.log(`${used.size} metin denetlendi, hepsinin İngilizcesi var.`);
