// Ortak deneme ortamı: uygulamayı sahte cihazlarla, temiz bir kullanıcı klasöründe açar.
const { app, BrowserWindow, session } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { seed } = require("./urunler.cjs");

const root = process.env.KOK ?? path.join(__dirname, "..");
const hid = (vendorId, productId, product, { usages = [2, 6], release = 0x100, manufacturer = "", serial = "SERI9", extra = [] } = {}) => [
  ...usages.map((usage, i) => ({ usagePage: 1, usage, interface: i })),
  ...extra.map((e, i) => ({ interface: usages.length + i, ...e })),
].map((part) => ({ vendorId, productId, product, manufacturer, release, serialNumber: serial, ...part, path: `\\\\?\\hid#vid_${vendorId.toString(16).padStart(4, "0")}&pid_${productId.toString(16).padStart(4, "0")}&mi_0${part.interface}#7&${part.interface}` }));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** page: sayfanın ilk satırından önce çalışacak ek kod. entry: açılacak giriş dosyası; kendi klasörünü kendisi seçerse data null verilir. */
async function start({ name = "deneme", raw = [], audio = [], storage = {}, size = [1280, 820], lang = "tr", products = true, keep = null, page = "", entry = "baslat.cjs", data = `/tmp/ekipman-e2e/${name}` } = {}) {
  // keep: önceki denemenin kullanıcı klasörü olduğu gibi kullanılır.
  if (data) {
    if (!keep) fs.rmSync(data, { recursive: true, force: true });
    fs.mkdirSync(data, { recursive: true });
    if (products && !keep) seed(data);
    app.setPath("userData", data);
  }
  const state = { raw };
  const load = Module._load;
  Module._load = (request, ...rest) => (request === "node-hid" ? { devicesAsync: async () => state.raw } : load(request, ...rest));
  const messages = [];
  app.on("web-contents-created", (_event, contents) => {
    contents.on("console-message", (event) => {
      const { level, message, sourceId, lineNumber } = event;
      if (level === "error" || level === "warning") messages.push(`${level}: ${message} (${path.basename(sourceId ?? "")}:${lineNumber})`);
    });
    contents.on("render-process-gone", (_e, d) => messages.push(`ekran çöktü: ${d.reason}`));
  });
  process.on("uncaughtException", (e) => messages.push(`ana süreç: ${e.stack}`));
  process.on("unhandledRejection", (e) => messages.push(`ana süreç: ${e?.stack ?? e}`));
  // Kayıtlar ve sahte ses aygıtları, uygulamanın ilk satırından önce hazır olur.
  const first = { "uph.lang": JSON.stringify(lang), ...Object.fromEntries(Object.entries(storage).map(([k, v]) => [k, JSON.stringify(v)])) };
  const preload = path.join(data ?? app.getPath("temp"), "sahte.cjs");
  fs.writeFileSync(preload, `
    const { contextBridge } = require("electron");
    contextBridge.executeInMainWorld({ func: (audio, first) => {
      if (location.protocol !== "file:") return;
      window.__ses = audio;
      if (!${!!keep} && !sessionStorage.getItem("hazir")) { for (const [k, v] of Object.entries(first)) localStorage.setItem(k, v); sessionStorage.setItem("hazir", "1"); }
      navigator.mediaDevices.enumerateDevices = async () => window.__ses.map((d) => ({ groupId: "", ...d }));
      ${page}
    }, args: [${JSON.stringify(audio)}, ${JSON.stringify(first)}] });`);
  app.whenReady().then(() => session.defaultSession.registerPreloadScript({ type: "frame", filePath: preload }));
  require(path.join(root, "dist-electron", entry));
  await app.whenReady();
  let w;
  for (let i = 0; i < 100 && !(w = BrowserWindow.getAllWindows()[0]); i++) await wait(50);
  w.setContentSize(...size);
  const js = (code) => w.webContents.executeJavaScript(code, true);
  const shot = async (file) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, (await w.webContents.capturePage()).toPNG());
  };
  const until = async (code, limit = 15000) => {
    for (const end = Date.now() + limit; Date.now() < end; await wait(100)) if (await js(code).catch(() => false)) return true;
    return false;
  };
  await until(`!!document.querySelector("header") && !!document.querySelector("main h1")`);
  await wait(400);
  return { app, w, js, shot, until, wait, state, messages, data, send: (list) => { state.raw = list; } };
}
module.exports = { start, hid, wait };
