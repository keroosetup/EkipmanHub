import { app, shell } from "electron";
import { NAME } from "./host";

export const QUIET = "--gizli";
/** Bilgisayar açılınca pencere göstermeden başlar; ses modu ve mikrofon ayarı kendiliğinden sürer. */
const entry = { path: process.execPath, args: [QUIET] };
/**
 * Windows'un başlangıç listesinde açık mı? openAtLogin kullanılmaz: Electron onu kendi verdiği addan okur,
 * kayıt ise uygulamanın adıyla yazılır; ayar kaydolduğu hâlde "kapalı" görünürdü.
 */
const isOn = (): boolean => app.getLoginItemSettings(entry).launchItems.some((item) => item.name === NAME && item.enabled);
/** on verilirse önce yazar. Sonra Windows'taki gerçek durumu döndürür. */
export function openAtLogin(on?: boolean): boolean {
  // Store sürümünde bu ayar Windows'un kendi sayfasındadır.
  if (process.windowsStore) {
    if (on !== undefined) void shell.openExternal("ms-settings:startupapps");
    return false;
  }
  if (process.platform !== "win32" || !app.isPackaged) return false;
  if (on !== undefined) app.setLoginItemSettings({ ...entry, name: NAME, openAtLogin: on, enabled: on });
  return isOn();
}
