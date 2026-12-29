/*
 * Deneme paketinin girişi. Asıl uygulamanın yanına kurulur: kendi klasörü, kendi kimliği ve kendi başlangıç kaydı vardır.
 * Asıl uygulamanın ayarları yalnızca okunur ve bir kez kopyalanır; ona hiçbir şey yazılmaz.
 */
const { app, dialog } = require("electron");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const NAME = "EkipmanHub Deneme";
const APP_ID = "com.kokpit.app.deneme";
const MAIN_APP = "EkipmanHub.exe";
const MAIN_NAME = "EkipmanHub";
const DATA_FOLDER = "Universal Peripheral Hub";
const own = path.join(app.getPath("appData"), `${NAME} Verisi`);
const first = !fs.existsSync(own);
fs.mkdirSync(own, { recursive: true });
app.setPath("userData", own);

/** Asıl uygulama açık mı? İkisi aynı cihaza aynı anda bağlanırsa cevapları birbirine karışır. */
function mainAppRuns() {
  if (process.platform !== "win32") return false;
  try {
    const list = execFileSync("tasklist", ["/FI", `IMAGENAME eq ${MAIN_APP}`, "/NH", "/FO", "CSV"], { windowsHide: true, encoding: "utf8", timeout: 8000 });
    return list.toLowerCase().includes(`"${MAIN_APP.toLowerCase()}"`);
  } catch {
    return false;
  }
}
/** Siteden kurulan sürümün klasörü, yoksa Store sürümününki. */
function mainData() {
  const packages = path.join(process.env.LOCALAPPDATA ?? "", "Packages");
  const stores = (() => {
    try {
      return fs.readdirSync(packages).filter((name) => /ekipmanhub/i.test(name)).map((name) => path.join(packages, name, "LocalCache", "Roaming", DATA_FOLDER));
    } catch {
      return [];
    }
  })();
  const age = (dir) => {
    try {
      return fs.statSync(path.join(dir, "Local Storage", "leveldb")).mtimeMs;
    } catch {
      return 0;
    }
  };
  // İkisi de kuruluysa en son kullanılan.
  return [path.join(app.getPath("appData"), DATA_FOLDER), ...stores].filter(age).sort((a, b) => age(b) - age(a))[0];
}
/** Kayıtlı cihazlar, seçimler ve temizlenmiş fotoğraflar kopyalanır. Kopyalanamazsa deneme boş ayarlarla açılır. */
function copyOnce() {
  if (!first) return;
  const from = mainData();
  if (!from) return;
  for (const part of ["Local Storage", "urunler"]) {
    try {
      fs.cpSync(path.join(from, part), path.join(own, part), { recursive: true, filter: (file) => path.basename(file) !== "LOCK" });
    } catch {
      fs.rmSync(path.join(own, part), { recursive: true, force: true });
    }
  }
}
/** Windows'taki kimlik ve "bilgisayarla birlikte aç" kaydı asıl uygulamanınkiyle karışmaz. */
function separate() {
  const setId = app.setAppUserModelId.bind(app);
  app.setAppUserModelId = () => setId(APP_ID);
  const write = app.setLoginItemSettings.bind(app);
  app.setLoginItemSettings = (settings) => write({ ...settings, name: NAME });
  const read = app.getLoginItemSettings.bind(app);
  app.getLoginItemSettings = (options) => {
    const now = read(options);
    return { ...now, launchItems: (now.launchItems ?? []).map((item) => ({ ...item, name: item.name === NAME ? MAIN_NAME : `${item.name} (başka)` })) };
  };
  app.on("browser-window-created", (_event, window) => {
    window.on("page-title-updated", (event) => event.preventDefault());
    // Pencere kendi adını kurulurken alır; bizimki ondan sonra yazılır.
    setImmediate(() => window.setTitle(NAME));
  });
}

if (mainAppRuns()) {
  void app.whenReady().then(() => {
    const again = dialog.showMessageBoxSync({
      type: "info",
      title: NAME,
      message: "Önce asıl EkipmanHub'ı kapat",
      detail: "İkisi aynı anda açıkken cihazlarına birlikte bağlanır ve ayarlar karışır.\n\nSaatin yanındaki EkipmanHub simgesine sağ tıkla, Çık'ı seç, sonra Yeniden dene'ye bas.",
      buttons: ["Yeniden dene", "Vazgeç"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    // İlk açılış sayılmasın: ayarlar bir sonraki açılışta kopyalanır.
    if (first) fs.rmSync(own, { recursive: true, force: true });
    if (again === 0) app.relaunch();
    app.exit(0);
  });
} else {
  copyOnce();
  separate();
  require("./baslat.cjs");
}
