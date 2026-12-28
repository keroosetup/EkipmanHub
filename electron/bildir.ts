import { BrowserWindow, session, shell } from "electron";
import { FORM } from "../src/core/print";

/** Raporu dolu halde açar. Gönder'e kullanıcı basar; uygulama kendiliğinden hiçbir şey yollamaz. */
export const formUrl = (report: string): string => `${FORM}?rapor=${encodeURIComponent(report)}`;
let open: BrowserWindow | null = null;
export function openReport(parent: BrowserWindow | null, report: unknown, title: string): boolean {
  if (typeof report !== "string" || !report.trim() || report.length > 9000) return false;
  if (open && !open.isDestroyed()) open.close();
  // Ayrı ve kalıcı olmayan oturum: çerez kalmaz, sayfa uygulamanın dosyalarına ulaşamaz.
  const s = session.fromPartition("rapor"); s.setPermissionRequestHandler((_w, _p, done) => done(false)); s.setPermissionCheckHandler(() => false);
  const w = open = new BrowserWindow({ width: 720, height: 760, ...(parent ? { parent } : {}), title, autoHideMenuBar: true, backgroundColor: "#000000", webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  const inside = (url: string) => { try { const u = new URL(url); return u.protocol === "https:" && u.hostname === "tally.so"; } catch { return false; } };
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) void shell.openExternal(url); return { action: "deny" }; });
  w.webContents.on("will-navigate", (e, url) => { if (!inside(url)) { e.preventDefault(); if (/^https:/.test(url)) void shell.openExternal(url); } });
  w.on("page-title-updated", (e) => e.preventDefault()); w.on("closed", () => { if (open === w) open = null; });
  void w.loadURL(formUrl(report)).catch(() => undefined); return true;
}
