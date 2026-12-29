import { BrowserWindow, session, shell } from "electron";
import { FORM } from "../src/shared/reports";

const MAX_LENGTH = 9000;
const HOST = new URL(FORM).hostname;
export const formUrl = (report: string): string => `${FORM}?rapor=${encodeURIComponent(report)}`;
const isInside = (url: string): boolean => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname === HOST;
  } catch {
    return false;
  }
};
const outside = (url: string): void => {
  if (url.startsWith("https:")) void shell.openExternal(url);
};
let current: BrowserWindow | null = null;
/** Raporu dolu halde açar. Gönder'e kullanıcı basar; uygulama kendiliğinden hiçbir şey yollamaz. */
export function openReport(parent: BrowserWindow | null, report: string, title: string): boolean {
  if (!report.trim() || report.length > MAX_LENGTH) return false;
  if (current && !current.isDestroyed()) current.close();
  // Ayrı ve kalıcı olmayan oturum: çerez kalmaz, sayfa uygulamanın dosyalarına ulaşamaz.
  const s = session.fromPartition("rapor");
  s.setPermissionRequestHandler((_contents, _permission, done) => done(false));
  s.setPermissionCheckHandler(() => false);
  const window = new BrowserWindow({
    width: 720,
    height: 760,
    ...(parent ? { parent } : {}),
    title,
    autoHideMenuBar: true,
    backgroundColor: "#000000",
    webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  current = window;
  window.webContents.setWindowOpenHandler(({ url }) => {
    outside(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event) => {
    if (isInside(event.url)) return;
    event.preventDefault();
    outside(event.url);
  });
  window.on("page-title-updated", (event) => event.preventDefault());
  window.on("closed", () => {
    if (current === window) current = null;
  });
  void window.loadURL(formUrl(report)).catch(() => undefined);
  return true;
}
