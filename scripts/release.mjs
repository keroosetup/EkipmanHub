// Yeni sürümü imzalar: node scripts/release.mjs <imza.pem> <hedef klasör> "Not 1" "Not 2"
// Önce: npm run build && npx electron-builder --win dir --x64 --publish never
// Ortam: ASAR=<app.asar>  SETUP=<kurulum.exe>  YENI_KURULUM=1 (kurulumun kendisi değiştiyse)
import { createHash, createPrivateKey, sign } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { site } from "./site.mjs";

const SETUP_NAME = "EkipmanHub-Mini-Kurulum.exe";
const [key, out, ...notes] = process.argv.slice(2);
if (!key || !out || !notes.length) throw new Error("Neler değiştiğini yaz: site ve uygulama bunu gösterir.");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const { version } = json("package.json");
const app = readFileSync(process.env.ASAR ?? "release/win-unpacked/resources/app.asar");
const base = `${json("node_modules/electron/package.json").version}/${json("node_modules/node-hid/package.json").version}`;
/**
 * Tarayıcı ve Windows, dosyayı tanıdıkça uyarıyı azaltır; dosya değişince tanınma sıfırlanır. Motor aynıysa
 * yayındaki kurulum dosyası korunur, uygulama ilk açılışta kendini günceller.
 */
function liveSetup() {
  const live = path.join(out, SETUP_NAME);
  if (process.env.YENI_KURULUM || !existsSync(live)) return null;
  try {
    const old = JSON.parse(Buffer.from(json(path.join(out, "surum.json")).data, "base64").toString());
    return old.base === base ? readFileSync(live) : null;
  } catch {
    return null; // ilk yayın
  }
}
const kept = liveSetup();
const setup = kept ?? readFileSync(process.env.SETUP ?? "release/kucuk-cikti/EkipmanHub Mini Kurulum.exe");
const packed = gzipSync(app, { level: 9 });

mkdirSync(out, { recursive: true });
for (const file of readdirSync(out)) if (file.startsWith("app-")) rmSync(path.join(out, file));
const write = (file, bytes) => {
  writeFileSync(path.join(out, file), bytes);
  return { file, sha256: sha256(bytes), size: bytes.length };
};
const release = { version, base, notes, inner: sha256(app), app: write(`app-${version}.asar.gz`, packed), setup: write(SETUP_NAME, setup) };
const data = Buffer.from(JSON.stringify(release));
const signature = sign(null, data, createPrivateKey(readFileSync(key)));
writeFileSync(path.join(out, "surum.json"), JSON.stringify({ data: data.toString("base64"), sig: signature.toString("base64") }));
console.log(version, packed.length, setup.length, kept ? "kurulum dosyası aynı kaldı" : "kurulum dosyası yenilendi");
if (path.resolve(out) === path.resolve("docs/guncelleme")) site(version, notes);
