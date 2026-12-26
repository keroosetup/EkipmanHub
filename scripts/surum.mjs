// Yeni sürümü imzalar: node scripts/surum.mjs <imza.pem> <hedef klasör> "Not 1" "Not 2"
import { createHash, createPrivateKey, sign } from "node:crypto"; import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import path from "node:path"; import { gzipSync } from "node:zlib"; import { site } from "./site.mjs";
const [key, out, ...notes] = process.argv.slice(2); if (!notes.length) throw new Error("Neler değiştiğini yaz: site ve uygulama bunu gösterir.");
const json = (f) => JSON.parse(readFileSync(f, "utf8")), { version } = json("package.json"), sha = (b) => createHash("sha256").update(b).digest("hex");
const app = readFileSync(process.env.ASAR ?? "release/win-unpacked/resources/app.asar"), gz = gzipSync(app, { level: 9 }), base = `${json("node_modules/electron/package.json").version}/${json("node_modules/node-hid/package.json").version}`;
// Tarayıcı ve Windows, dosyayı tanıdıkça uyarıyı azaltır; dosya değişince tanınma sıfırlanır. Motor aynıysa yayındaki kurulum dosyası korunur, uygulama ilk açılışta kendini günceller.
// Kurulumun kendisi değiştiyse: YENI_KURULUM=1
const SETUP = "EkipmanHub-Mini-Kurulum.exe", live = path.join(out, SETUP); let keep = false; try { keep = !process.env.YENI_KURULUM && JSON.parse(Buffer.from(json(path.join(out, "surum.json")).data, "base64").toString()).base === base && existsSync(live); } catch { /* ilk yayın */ }
const setup = readFileSync(keep ? live : process.env.SETUP ?? "release/kucuk-cikti/EkipmanHub Mini Kurulum.exe");
mkdirSync(out, { recursive: true }); for (const f of readdirSync(out)) if (/^app-/.test(f)) rmSync(path.join(out, f));
const file = (name, b) => { writeFileSync(path.join(out, name), b); return { file: name, sha256: sha(b), size: b.length }; };
const data = Buffer.from(JSON.stringify({ version, base, notes, inner: sha(app), app: file(`app-${version}.asar.gz`, gz), setup: file(SETUP, setup) }));
writeFileSync(path.join(out, "surum.json"), JSON.stringify({ data: data.toString("base64"), sig: sign(null, data, createPrivateKey(readFileSync(key))).toString("base64") }));
console.log(version, gz.length, setup.length, keep ? "kurulum dosyası aynı kaldı" : "kurulum dosyası yenilendi");
if (path.resolve(out) === path.resolve("docs/guncelleme")) site(version, notes);
