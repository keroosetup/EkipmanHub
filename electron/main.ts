import { app, Menu, nativeTheme, net, Notification, session, shell } from "electron";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pause, withTimeout } from "../src/shared/errors";
import { tx, useLang } from "../src/shared/i18n";
import type { UpdateState } from "../src/shared/release";
import { SITES } from "../src/shared/sites";
import { openFile, saveFile } from "./files";
import { HidList } from "./hid-list";
import { APP_ID, DATA_FOLDER, host, NAME } from "./host";
import { handle, receive } from "./ipc";
import { openAtLogin, QUIET } from "./login";
import { clearOldEq } from "./old-eq";
import { ParentSerials } from "./parent-serial";
import { allowOwnScreen } from "./permissions";
import { getCut, loadCuts, saveCut } from "./products/cut-store";
import { loadImage } from "./products/images";
import { photoModels } from "./products/photo-model";
import { MakerProgram } from "./program";
import { loadAll, type Fetch } from "./products/shop-list";
import { openReport } from "./report";
import { refreshShortcuts } from "./shortcuts";
import { SiteView } from "./site";
import { WindowsHelper } from "./sound/helper";
import { SoundMode, type Way } from "./sound/mode";
import { TrayIcon } from "./tray";
import { TRIAL } from "./update/pick-app";
import { askStore, STORE, StoreUpdater } from "./update/store";
import { HOME, Updater } from "./update/updater";
import { MainWindow } from "./window";

/** Programın dosyaları: inen sürümde de kurulu sürümde de bu dosyanın bir üstü. */
const FILES = path.join(__dirname, "..");
const FROM_STORE = !!process.windowsStore;
const WINDOWS = process.platform === "win32";
const CAPTURE_LIMIT = 20_000;
const QUIT_LIMIT = 2500;
const FRONT_EVERY = 1500;
const FIRST_UPDATE_CHECK = 4000;
const UPDATE_EVERY = 1_800_000;
const SHORTCUT_WAIT = 6000;

// Eski başlatıcılar bu ayarı yapmaz: önceki sürümün ayarları ve kayıtlı cihazları korunur.
if (path.basename(app.getPath("userData")) === app.getName()) app.setPath("userData", path.join(app.getPath("appData"), DATA_FOLDER));
// Bildirimler ve görev çubuğu, kurulumun kısayola yazdığı kimlikle eşleşir. Store sürümünde kimliği Windows verir.
if (WINDOWS && app.isPackaged && !FROM_STORE) app.setAppUserModelId(APP_ID);

const DATA = app.getPath("userData");
const SHOP_DATA = path.join(DATA, "urunler");
const fetchUrl: Fetch = (url, init) => net.fetch(url, init);
const fetchFresh = (url: string): Promise<Response> => net.fetch(url, { cache: "no-store" });

/* ---- Ses ---- */
const helper = new WindowsHelper(DATA);
/**
 * Bir önceki seferden yarım kalan değişiklik geri alınmadan yeni ayar yapılmaz. Ancak program gerçekten açılırken başlar:
 * ikinci kez açılıp hemen kapanan kopya, çalışan programın ses ayarını geri almasın.
 */
let repaired: Promise<void> = Promise.resolve();
let capturing: Way | null = null;
const mode = new SoundMode(helper, {
  capture: async (way) => {
    capturing = way;
    try {
      return (await withTimeout(window.run("window.kokpitSes?.()"), CAPTURE_LIMIT, () => "Ses yakalama yanıt vermedi")) === true;
    } catch {
      return false;
    } finally {
      capturing = null;
    }
  },
  hears: () =>
    window.run("window.kokpitDinle?.()").then(
      (heard) => heard !== false,
      () => true,
    ),
  flow: (state) => window.send("sound:info", state),
  end: (why) => window.send("sound:end", why),
});
/** Gürültü engelleme bir mikrofonu kısıp açıyor. */
let gating = false;
let front: ReturnType<typeof setInterval> | undefined;
function watchFront(on: boolean): void {
  clearInterval(front);
  front = undefined;
  if (!on) return;
  let asking = false;
  front = setInterval(() => {
    if (asking) return;
    asking = true;
    void helper.front().then((name) => {
      asking = false;
      if (name) window.send("front", name);
    });
  }, FRONT_EVERY);
}
/** Pencere kapansa da sürmesi gereken bir iş var mı? */
const working = (): boolean => mode.on || gating || front !== undefined;
/** Windows'ta değiştirilen her şey eski haline döner. */
async function releaseSound(): Promise<void> {
  watchFront(false);
  gating = false;
  await Promise.all([mode.stop(), helper.ungate()]);
}

/* ---- Pencere, simge ve üretici sayfası ---- */
let quitting = false;
let explained = false;
const window = new MainWindow({
  app: FILES,
  quiet: process.argv.includes(QUIET),
  stays: () => !quitting && working() && tray?.available === true,
  onHide: () => {
    if (!explained) tray?.say(NAME, tx("Ses ayarın çalışmaya devam ediyor. Tamamen kapatmak için bu simgeye sağ tıklayıp Çık'ı seç."));
    explained = true;
  },
  onClosed: () => site.close(),
  release: async () => {
    site.close();
    await Promise.race([releaseSound(), pause(QUIT_LIMIT)]);
  },
});
const site = new SiteView(
  () => window.current,
  (state) => window.send("site:state", state),
  FROM_STORE,
);
let tray: TrayIcon | null = null;

/* ---- Güncelleme ---- */
let announced = "";
/** Pencere arkadaysa Windows bildirimi de çıkar; her sürüm için bir kez. */
function announce(s: UpdateState): void {
  const isNew = s.state === "ready" || s.state === "setup" || s.state === "store";
  const key = s.version ?? s.state;
  if (!isNew || announced === key || !Notification.isSupported()) return;
  announced = key;
  if (window.focused) return;
  const notification = new Notification({ title: tx("Yeni Güncelleme mevcut"), icon: path.join(FILES, "build", "icon.png") });
  notification.on("click", () => window.show());
  notification.show();
}
const tellUpdate = (s: UpdateState): void => {
  announce(s);
  window.send("update:state", s);
};
const updater = new Updater({
  dir: host.dir,
  version: host.version,
  base: host.base,
  home: (!app.isPackaged && process.env.EKIPMAN_TEST) || HOME,
  files: host.fs.promises,
  get: fetchFresh,
  // Store sürümünde motor değişikliğini Windows kurar; "yeniden kur" denmez.
  say: (s) => {
    if (!(FROM_STORE && s.state === "setup")) tellUpdate(s);
  },
});
const store = new StoreUpdater({
  version: host.version,
  get: fetchFresh,
  ask: (args, options) => askStore(path.join(process.resourcesPath, "magaza.exe"), args, options),
  window: () => {
    const handleBytes = window.current?.getNativeWindowHandle();
    return handleBytes?.length === 8 ? String(handleBytes.readBigInt64LE()) : null;
  },
  open: () => shell.openExternal(STORE),
  say: tellUpdate,
});
/** Store sürümü de küçük güncellemeleri kendi indirir; yalnızca motor değişirse Store paketi gerekir. */
const needsStore = (): boolean => FROM_STORE && updater.state.state === "setup";
async function checkUpdate(): Promise<UpdateState> {
  const state = await updater.check();
  return needsStore() ? store.check() : state;
}
async function applyUpdate(): Promise<void> {
  if (needsStore()) {
    await store.apply();
    return;
  }
  if (updater.state.state === "ready") {
    app.relaunch({ args: process.argv.slice(1).filter((a) => a !== QUIET) });
    app.quit();
    return;
  }
  if (updater.state.state !== "setup") return;
  const file = await updater.setup();
  if (!file) return;
  spawn(file, ["--updated"], { detached: true, stdio: "ignore" }).unref();
  app.quit();
}

/* ---- Ekrandan gelen işler ---- */
function connectScreen(): void {
  const devices = new HidList(new ParentSerials(app.getPath("userData")));
  handle("hid:list", () => devices.read());
  devices.watch((list) => window.send("hid:changed", list));

  handle("file:save", (name, text, kind) => saveFile(window.current, name, text, kind));
  handle("file:open", () => openFile(window.current));
  handle("report:open", (text) => openReport(window.current, text, tx("Sorun bildir")));

  let products: ReturnType<typeof loadAll> | null = null;
  handle("products:list", async () => {
    products ??= loadAll(SHOP_DATA, fetchUrl, (list) => window.send("products:changed", list));
    const { list, missed } = await products;
    // İnternet yoktu veya bir mağaza yanıt vermedi: ekran yeniden sorunca eksikler denenir.
    if (missed) products = null;
    return list;
  });
  handle("products:image", (url, width) => loadImage(SHOP_DATA, url, width, fetchUrl));
  handle("cut:load", () => loadCuts(SHOP_DATA));
  handle("cut:get", (key) => getCut(SHOP_DATA, key));
  handle("cut:save", (key, data) => saveCut(SHOP_DATA, key, data));
  handle("photo:models", (fine) => photoModels(FILES, SHOP_DATA, fetchUrl, fine));

  handle("site:open", (key, device) => site.show(key, device));
  handle("site:download", (key) => {
    const page = SITES.find((s) => s.key === key && s.download);
    if (page && !FROM_STORE) void shell.openExternal(page.url);
  });
  handle("site:browser", (key) => {
    const page = SITES.find((s) => s.key === key && !s.download);
    if (page) void shell.openExternal(page.url);
  });
  const programs = new MakerProgram(
    [process.env.ProgramData ?? "", app.getPath("appData")].filter(Boolean).map((dir) => path.join(dir, "Microsoft", "Windows", "Start Menu", "Programs")),
    { read: (link) => shell.readShortcutLink(link), exists: existsSync, open: (file) => shell.openPath(file) },
  );
  handle("maker:find", (key) => programs.find(key));
  handle("maker:start", (key) => programs.start(key));
  receive("site:place", (box) => site.place(box));
  receive("site:reload", () => site.reload());
  receive("site:close", () => site.close());

  handle("basic", async (key, value) => {
    await repaired;
    return helper.basic(key, value);
  });
  handle("mic", async (name, change) => {
    await repaired;
    return helper.mic(name, change);
  });
  handle("sound:start", async (headset) => {
    await repaired;
    if (!window.current) return tx("Ses modu başlatılamadı.");
    return mode.start(headset, () => tx("Windows ses akışı alınamadı. Bilgisayarı yeniden başlatıp dene."));
  });
  handle("sound:stop", (restore) => mode.stop(restore));
  handle("gate", async (mic) => {
    await repaired;
    if (mic === null) {
      gating = false;
      await helper.ungate();
      return true;
    }
    gating = await helper.gate(mic);
    return gating;
  });
  handle("gate:cut", (db) => helper.cut(db));
  // Öndeki programa göre ses modu: yalnızca kullanıcı açtıysa bakılır.
  handle("front:watch", async (on) => {
    await repaired;
    watchFront(on);
  });
  handle("front:apps", async () => {
    await repaired;
    return helper.apps();
  });
  handle("login", openAtLogin);

  handle("update:info", () => ({ version: host.version, now: needsStore() ? store.state : updater.state, store: FROM_STORE }));
  handle("update:check", checkUpdate);
  handle("update:apply", applyUpdate);

  receive("ui:ready", () => {
    // Pencere çizildiyse bu sürüm sağlamdır; başlatıcının deneme sayacı silinir.
    host.fs.rm(path.join(host.dir, TRIAL), { force: true }, () => undefined);
    window.ready();
  });
  receive("theme", (theme) => {
    nativeTheme.themeSource = theme;
    window.current?.setBackgroundColor(nativeTheme.shouldUseDarkColors ? "#000000" : "#ffffff");
  });
  receive("lang", (lang) => {
    useLang(lang);
    tray?.draw();
  });
  receive("reload", () => void window.reload());
  receive("battery", (all, low) => {
    tray?.show(all);
    for (const b of low) tray?.say(b.name, tx("Pil %{0} kaldı. Şarja takmayı unutma.", b.percent));
  });
}
/** Yeni simge, eski kurulumun masaüstü ve başlat menüsü kısayollarına da konur. */
function renewShortcuts(): void {
  try {
    const icon = path.join(DATA, "simge-e.ico");
    writeFileSync(icon, readFileSync(path.join(FILES, "build", "icon.ico")));
    const folders = [app.getPath("desktop"), path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs")];
    refreshShortcuts({ exists: existsSync, read: (p) => shell.readShortcutLink(p), update: (p, d) => shell.writeShortcutLink(p, "update", d) }, folders, process.execPath, icon);
  } catch {
    // Simge yenilenemezse eskisi kalır.
  }
}

if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => window.show());
  app.on("window-all-closed", () => app.quit());
  // Çıkarken Windows'ta değiştirilen her şey eski haline döner; takılırsa en çok 2,5 saniye beklenir.
  app.on("before-quit", (event) => {
    if (quitting) return;
    quitting = true;
    if (!working()) return;
    event.preventDefault();
    void Promise.race([releaseSound(), pause(QUIT_LIMIT)]).then(() => app.quit());
  });
  void app.whenReady().then(() => {
    repaired = helper.repair();
    Menu.setApplicationMenu(null);
    allowOwnScreen(session.defaultSession, () => capturing);
    connectScreen();
    void clearOldEq(path.join(process.env.ProgramFiles ?? "C:\\Program Files", "EqualizerAPO", "config"));
    window.open();
    tray = new TrayIcon(FILES, () => window.show());
    if (WINDOWS && app.isPackaged && !FROM_STORE) setTimeout(renewShortcuts, SHORTCUT_WAIT);
    if (app.isPackaged || process.env.EKIPMAN_TEST) {
      setTimeout(() => void checkUpdate(), FIRST_UPDATE_CHECK);
      setInterval(() => void checkUpdate(), UPDATE_EVERY);
    }
  });
} else {
  app.quit();
}
