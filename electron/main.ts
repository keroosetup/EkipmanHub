import { nativeTheme, Notification, app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, session, shell, Tray } from "electron";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { freshShortcuts } from "./simge";
import { net } from "electron";
import { clearOldEq } from "./eq";
import { createSound } from "./sound";
import { spawn } from "node:child_process";
import type { UpdateState } from "../src/core/release";
import { createStore, createUpdater, HOME, STORE } from "./update";
import { askStore } from "./magaza";
import { fineModel } from "./photo-model";
import { cutGet, cutLoad, cutSave, loadAll, loadImage } from "./products";
import { createSite } from "./site";
import { SITES } from "../src/core/sites";
import { pct, tx, useLang } from "../src/core/dil";
import { openReport } from "./bildir";

const NAME = "EkipmanHub";
/** baslat.ts'ten gelir: node-hid ve motor kurulu programdan, geri kalan her şey en yeni sürümden. */
const host = (globalThis as unknown as { ekipman: { hid(): unknown; fs: typeof import("node:fs"); base: string; dir: string; version: string } }).ekipman;
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let lastSignature = "";

/** node-hid yalnızca LİSTELEMEK için kullanılır; ana süreç hiçbir cihaza veri yazmaz. */
let listHid: (() => Promise<unknown[]>) | null = null;
let hidError: string | null = null;
try {
  const hid = host.hid() as { devicesAsync(): Promise<unknown[]> };
  listHid = () => hid.devicesAsync();
} catch (error) {
  hidError = String(error);
}

async function scan(force = false) {
  if (!listHid || !win || win.isDestroyed()) return;
  try {
    const list = await listHid();
    const signature = JSON.stringify(list);
    if (force || signature !== lastSignature) {
      lastSignature = signature;
      win.webContents.send("hid:changed", list);
    }
    hidError = null;
  } catch (error) {
    hidError = String(error);
  }
}

/** Açık ses modu veya mikrofon ayarı varken pencere kapanınca uygulama sağ alttaki simgede çalışmaya devam eder. */
let shownOnce = false;
const busy = new Set<string>(); let quitting = false, told = false, follow: ReturnType<typeof setInterval> | undefined;
const site = createSite(() => (win && !win.isDestroyed() ? win : null), (state) => { if (win && !win.isDestroyed()) win.webContents.send("site:state", state); });

let trayList: { name: string; percent: number; charging: boolean }[] = [];
/** Sağ alttaki simge: üstüne gelince ve sağ tıklayınca cihazların pilini gösterir. */
function drawTray(list: { name: string; percent: number; charging: boolean }[]) {
  trayList = list; if (!tray) return; const lines = list.map((b) => `${b.name}: ${pct(b.percent)}${b.charging ? tx(", şarj oluyor") : ""}`);
  tray.setToolTip([NAME, ...lines].join("\n").slice(0, 127));
  tray.setContextMenu(Menu.buildFromTemplate([
    ...lines.map((label) => ({ label, enabled: false })), ...(lines.length ? [{ type: "separator" as const }] : []),
    { label: tx("Pencereyi göster"), click: () => { if (!win) createWindow(); win?.show(); win?.focus(); } },
    { label: tx("Çık"), click: () => app.quit() },
  ]));
}
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 980, minHeight: 640,
    backgroundColor: "#000000", title: NAME, show: false, autoHideMenuBar: true,
    icon: path.join(__dirname, "../build/icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required" },
  });
  win.on("close", (e) => { if (quitting || !busy.size || !tray) return; e.preventDefault(); win?.hide(); if (!told) { told = true; tray.displayBalloon?.({ title: NAME, content: tx("Ses ayarın çalışmaya devam ediyor. Tamamen kapatmak için bu simgeye sağ tıklayıp Çık'ı seç.") }); } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  void win.loadFile(path.join(__dirname, "../dist/index.html"));
  // Pencere, kartlar ve görseller çizildikten sonra görünür; sorun olursa en geç 3 saniyede açılır.
  const hidden = process.argv.includes("--gizli") && !shownOnce; shownOnce = true;
  if (!hidden) { const w = win, show = () => { if (!w.isDestroyed() && !w.isVisible()) w.show(); }; ipcMain.once("ui:ready", show); setTimeout(show, 3000); }
  win.on("closed", () => { site.close(); win = null; });
}

// Ad değişse de önceki sürümün ayarları ve kayıtlı cihazları korunur.
if (path.basename(app.getPath("userData")) === app.getName()) app.setPath("userData", path.join(app.getPath("appData"), "Universal Peripheral Hub"));

const sound = createSound(app.getPath("userData"));
app.on("before-quit", (e) => { if (quitting) return; quitting = true; if (!busy.size) return; e.preventDefault(); clearInterval(follow); void Promise.race([Promise.all([sound.unroute(), sound.ungate()]), new Promise((r) => setTimeout(r, 2500))]).then(() => app.quit()); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win?.isMinimized()) win.restore(); win?.show(); win?.focus(); });
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const allowed = new Set(["hid", "speaker-selection", "pointerLock", "display-capture", "clipboard-sanitized-write"]);
    // Mikrofon yalnızca uygulamanın kendi mikrofon testi için açılır; kamera isteği reddedilir.
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission) || permission === "media");
    session.defaultSession.setPermissionRequestHandler((_wc, permission, done, d) => { const types = (d as { mediaTypes?: string[] }).mediaTypes ?? []; done(allowed.has(permission) || (permission === "media" && types.length > 0 && types.every((t) => t === "audio"))); });
    session.defaultSession.setDevicePermissionHandler((details) => details.deviceType === "hid");

    ipcMain.handle("hid:list", async () => ({ devices: listHid ? await listHid().catch((e) => { hidError = String(e); return []; }) : [], error: hidError }));
    const store = path.join(app.getPath("userData"), "urunler"), get = (url: string, init?: object) => net.fetch(url, init);
    let products: ReturnType<typeof loadAll> | null = null;
    ipcMain.handle("products:list", async () => { products ??= loadAll(store, get, (list) => win?.webContents.send("products:changed", list)); const list = await products; if (!list.length) products = null; return list; });
    // Hazırlanmış (arka planı silinmiş) görseller diskte durur; sonraki açılışta işlem yapılmadan gelir.
    ipcMain.handle("cut:load", () => cutLoad(store)); ipcMain.handle("cut:get", (_e, key) => cutGet(store, key));
    const ortWasm = async () => { const at = path.join(__dirname, "../dist/assets"); return readFile(path.join(at, (await readdir(at)).find((f) => /^ort-wasm.*\.wasm$/.test(f))!)); }, quick = () => readFile(path.join(__dirname, "../dist/model/u2netp.onnx"));
    ipcMain.handle("cut:model", async (_e, fine) => { if (fine !== true) return { net: await quick(), wasm: await ortWasm() }; const big = await fineModel(store, get); return big && { net: await quick(), fine: big, wasm: await ortWasm() }; });
    ipcMain.handle("cut:save", (_e, key, data) => cutSave(store, key, data));
    ipcMain.handle("products:image", (_e, url: string, width: number) => loadImage(store, String(url), Number(width), get));
    const eqDir = path.join(process.env.ProgramFiles ?? "C:\\Program Files", "EqualizerAPO", "config");
    void clearOldEq(eqDir);
    const fixed = sound.repair();
    ipcMain.on("theme", (_e, t) => { nativeTheme.themeSource = t === "light" || t === "system" ? t : "dark"; win?.setBackgroundColor(nativeTheme.shouldUseDarkColors ? "#000000" : "#ffffff"); });
    ipcMain.handle("basic", async (_e, key, value) => { await fixed; return sound.basic(key ?? undefined, value); });
    ipcMain.handle("mic", async (_e, name, change) => { await fixed; return sound.mic(name, change); });
    // Yalnızca ses modu başlarken ve yalnızca bilgisayarın kendi sesi verilir; ekran görüntüsü alınmaz.
    // İlk yol programların sesini çıkış susturulmadan önce alır. İkincisi çıkışın kendisini dinler; bazı sürücüler susturulan çıkışı ona sessiz verir.
    const WAYS = ["loopbackWithoutChrome", "loopback"]; let capturing: string | null = null;
    session.defaultSession.setDisplayMediaRequestHandler((request, done) => { if (capturing && request.frame) done({ video: request.frame, audio: capturing as "loopback" }); else done({}); });
    const grab = async (way: string): Promise<boolean> => { capturing = way; try { return !!(await win!.webContents.executeJavaScript("window.kokpitSes()", true)); } catch { return false; } finally { capturing = null; } };
    ipcMain.handle("sound:start", async (_e, headset) => {
      await fixed; if (!win || typeof headset !== "string") return "Ses modu başlatılamadı.";
      const problem = await sound.route(headset); if (problem) return problem;
      let at = 0; while (at < WAYS.length && !(await grab(WAYS[at]!))) at++;
      if (at === WAYS.length) { await sound.unroute(); return "Windows ses akışı alınamadı. Bilgisayarı yeniden başlatıp dene."; }
      busy.add("mod"); clearInterval(follow); let asking = false, loud = 0, silent = 0, heard = false, seen = 0, lost = 0;
      const tell = (state: string) => win?.webContents.send("sound:info", state); tell("wait");
      // Windows'ta ses çalıyor ama bize sessizlik geliyorsa öbür yola geçilir; o da olmazsa her şey geri alınır.
      const listen = async () => {
        if (sound.peak() < 0.01 || ++loud % 2) return true;
        if (heard) { if (seen + lost < 6) { if (sound.reach() > 0.0005) seen++; else lost++; if (seen + lost === 6) tell(seen ? "ok" : "lost"); } return true; }
        heard = await win!.webContents.executeJavaScript("window.kokpitDinle()").catch(() => true); if (heard || ++silent < 3) return true;
        silent = 0; while (++at < WAYS.length) if (busy.has("mod") && (await grab(WAYS[at]!))) return true; return false;
      };
      // Klavyedeki ses düğmeleri kulaklığı kısıp açmaya devam etsin.
      const mine = setInterval(() => { if (asking) return; asking = true; void (async () => { const good = await sound.sync(), fine = !good || (await listen()); asking = false; if ((!good || !fine) && follow === mine && busy.has("mod")) { clearInterval(mine); win?.webContents.send("sound:end", good); } })(); }, 250); follow = mine;
      return null;
    });
    ipcMain.handle("sound:stop", async (_e, restore) => { clearInterval(follow); busy.delete("mod"); await sound.unroute(restore !== false); });
    ipcMain.handle("gate", async (_e, name) => { await fixed; if (typeof name !== "string") { busy.delete("mik"); await sound.ungate(); return true; } const ok = await sound.gate(name); if (ok) busy.add("mik"); return ok; });
    // Öndeki programa göre ses modu: yalnızca kullanıcı açtıysa bakılır.
    let look: ReturnType<typeof setInterval> | undefined;
    ipcMain.handle("front:watch", (_e, on) => {
      clearInterval(look); busy.delete("oto"); if (on !== true) return; busy.add("oto"); let asking = false;
      look = setInterval(() => { if (asking) return; asking = true; void fixed.then(() => sound.front()).then((name) => { asking = false; if (name && win && !win.isDestroyed()) win.webContents.send("front", name); }); }, 1500);
    });
    ipcMain.handle("front:apps", async () => { await fixed; return sound.apps(); });
    ipcMain.on("battery", (_e, list, low) => {
      const clean = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 6).filter((b) => typeof b?.name === "string" && Number.isFinite(b.percent)) as { name: string; percent: number; charging: boolean }[];
      drawTray(clean(list)); for (const b of clean(low)) tray?.displayBalloon?.({ title: b.name, content: tx("Pil %{0} kaldı. Şarja takmayı unutma.", b.percent) });
    });
    ipcMain.handle("gate:cut", (_e, db) => sound.cut(db));
    // Bilgisayar açılınca pencere göstermeden başlar; ses modu ve mikrofon ayarı kendiliğinden sürer.
    const entry = { path: process.execPath, args: ["--gizli"] };
    ipcMain.handle("login", (_e, on) => { if (process.windowsStore) { if (typeof on === "boolean") void shell.openExternal("ms-settings:startupapps"); return false; } if (process.platform !== "win32" || !app.isPackaged) return false; if (typeof on === "boolean") app.setLoginItemSettings({ ...entry, name: NAME, openAtLogin: on }); return app.getLoginItemSettings(entry).openAtLogin; });
    ipcMain.handle("site:open", (_e, key, device) => site.open(key, device));
    ipcMain.handle("site:download", (_e, key) => { if (process.windowsStore) return; const s = SITES.find((x) => x.key === key && x.download); if (s) void shell.openExternal(s.url); });
    ipcMain.on("site:place", (_e, box) => site.place(box));
    ipcMain.on("lang", (_e, l) => { useLang(l === "en" ? "en" : "tr"); drawTray(trayList); });
    ipcMain.on("reload", () => { site.close(); win?.webContents.reload(); });
    ipcMain.on("site:reload", () => site.reload());
    ipcMain.on("site:close", () => site.close());
    ipcMain.handle("report:open", (_e, text) => openReport(win, text, tx("Sorun bildir")));
    ipcMain.handle("file:save", async (_e, name: string, text: string) => {
      if (!win) return null;
      const result = await dialog.showSaveDialog(win, { defaultPath: String(name), filters: [{ name: "JSON", extensions: ["json"] }] });
      if (result.canceled || !result.filePath) return null;
      await writeFile(result.filePath, String(text), "utf8");
      return result.filePath;
    });
    ipcMain.handle("file:open", async () => {
      if (!win) return null;
      const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "JSON", extensions: ["json"] }] });
      const file = result.filePaths[0];
      if (result.canceled || !file) return null;
      if ((await stat(file)).size > 2_000_000) throw new Error("Dosya bir profil için fazla büyük.");
      return readFile(file, "utf8");
    });

    let told2 = "";
    // Pencere arkadaysa Windows bildirimi de çıkar; her sürüm için bir kez.
    const announce = (s: UpdateState) => { if (!["ready", "setup", "store"].includes(s.state) || told2 === (s.version ?? s.state) || !Notification.isSupported()) return; told2 = s.version ?? s.state; if (win && !win.isDestroyed() && win.isFocused()) return;
      const n = new Notification({ title: tx("Yeni Güncelleme mevcut"), icon: path.join(__dirname, "../build/icon.png") }); n.on("click", () => { if (!win) createWindow(); win?.show(); win?.focus(); }); n.show(); };
    const tell = (s: UpdateState) => { announce(s); if (win && !win.isDestroyed()) win.webContents.send("update:state", s); };
    const updater = createUpdater({ dir: host.dir, version: host.version, base: host.base, home: (!app.isPackaged && process.env.EKIPMAN_TEST) || HOME, files: host.fs.promises, get: (url) => net.fetch(url, { cache: "no-store" }), say: (s) => { if (!(process.windowsStore && s.state === "setup")) tell(s); } });
    // Store sürümü de küçük güncellemeleri kendi indirir. Yalnızca motor değişirse kurulum gerekir; onu Windows, Store paketiyle yapar.
    const shop = createStore({
      version: host.version, get: (url) => net.fetch(url, { cache: "no-store" }), ask: (args, onPart, wait) => askStore(path.join(process.resourcesPath, "magaza.exe"), args, onPart, wait),
      window: () => { const b = win && !win.isDestroyed() ? win.getNativeWindowHandle() : null; return b?.length === 8 ? String(b.readBigInt64LE()) : null; },
      open: () => shell.openExternal(STORE), say: tell,
    });
    const engine = () => !!process.windowsStore && updater.state().state === "setup", lookNew = async () => { const s = await updater.check(); return engine() ? shop.check() : s; };
    ipcMain.handle("update:info", () => ({ version: host.version, now: engine() ? shop.state() : updater.state(), store: !!process.windowsStore }));
    ipcMain.handle("update:check", () => lookNew());
    ipcMain.handle("update:apply", async () => {
      if (engine()) { await shop.apply(); return; }
      const s = updater.state().state;
      if (s === "ready") { app.relaunch({ args: process.argv.slice(1).filter((a) => a !== "--gizli") }); app.quit(); }
      else if (s === "setup") { const file = await updater.setup(); if (file) { spawn(file, ["--updated"], { detached: true, stdio: "ignore" }).unref(); app.quit(); } }
    });
    // Pencere çizildiyse yeni sürüm sağlamdır; deneme sayacı silinir.
    ipcMain.once("ui:ready", () => { host.fs.rm(path.join(host.dir, "deneme.json"), { force: true }, () => undefined); });
    if (app.isPackaged || process.env.EKIPMAN_TEST) { setTimeout(() => void lookNew(), 4000); setInterval(() => void lookNew(), 18e5); }

    createWindow();
    if (process.platform === "win32" && app.isPackaged && !process.windowsStore) setTimeout(() => { try {
      const ico = path.join(app.getPath("userData"), "simge-e.ico"); writeFileSync(ico, readFileSync(path.join(__dirname, "../build/icon.ico")));
      freshShortcuts({ exists: existsSync, read: (p) => shell.readShortcutLink(p), update: (p, d) => shell.writeShortcutLink(p, "update", d) }, [app.getPath("desktop"), path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs")], process.execPath, ico);
    } catch { /* simge yenilenemezse eskisi kalır */ } }, 6000);
    try {
      tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "../build/tray.png")).resize({ width: 16, height: 16 }));
      drawTray([]);
      tray.on("click", () => { win?.show(); win?.focus(); });
    } catch { /* sistem tepsisi olmayan ortam */ }
    setInterval(() => void scan(), 1500);
  });
  app.on("window-all-closed", () => app.quit());
}
