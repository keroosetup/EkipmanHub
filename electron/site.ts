import { type BrowserWindow, session, shell, WebContentsView } from "electron";
import { isCommon, onSite, SITES, zoomFor, type Site } from "../src/core/sites";

interface Device { vendorId: number; productId: number }
const id = (d: Device) => `${d.vendorId}:${d.productId}`;

/**
 * Üreticinin ayar sayfasını uygulama penceresinin içinde açar. Sayfa ayrı bir oturumda çalışır:
 * uygulamanın dosyalarına ve verilerine ulaşamaz, yalnızca açılan cihazla USB HID üzerinden konuşur.
 */
export function createSite(win: () => BrowserWindow | null, say: (state: { key: string; state: "loading" | "ready" | "error" | "no-device" }) => void) {
  let size = { width: 0, height: 0 }, view: WebContentsView | null = null, site: Site | null = null, device: Device | null = null, ready = false; const granted = new Set<string>();
  const ok = (url: string | undefined) => !!site && !!url && onSite(site, url);
  const prepare = () => {
    const s = session.fromPartition("persist:ayar-sayfasi"); if (ready) return s; ready = true;
    // Sayfalar tarayıcı adına bakıp kendi masaüstü programı sanmasın diye yalın Chromium adı kullanılır.
    s.setUserAgent(s.getUserAgent().replace(/ (?:Electron|EkipmanHub|ekipmanhub|universal-peripheral-hub)\/\S+/g, ""));
    s.setPermissionCheckHandler((_w, p, origin) => p === "hid" && ok(origin));
    s.setPermissionRequestHandler((_w, p, done, d) => done(p === "hid" && ok(d.requestingUrl)));
    s.setDevicePermissionHandler((d) => d.deviceType === "hid" && ok(d.origin) && (granted.has(id(d.device as Device)) || (!!device && id(d.device as Device) === id(device))));
    // "Bağlan"a basınca tarayıcıdaki seçim penceresi yerine, açılan cihaz kendiliğinden seçilir.
    s.on("select-hid-device", (e, d, done) => { e.preventDefault(); const hit = d.deviceList.find((x) => device && id(x) === id(device)) ?? (site && isCommon(site) ? undefined : d.deviceList[0]); if (hit) granted.add(id(hit)); else if (site) say({ key: site.key, state: "no-device" }); done(hit?.deviceId); });
    if (process.windowsStore) s.on("will-download", (e, item) => { if (/\.(exe|msi|msix|zip|rar|7z)$/i.test(item.getFilename())) e.preventDefault(); }); // Store sürümünden program indirilmez
    return s;
  };
  const outside = (url: string) => { if (/^(https:|mailto:)/.test(url)) void shell.openExternal(url); };
  const close = () => { if (!view) return; try { win()?.contentView.removeChildView(view); } catch { /* pencere kapanmış */ } if (!view.webContents.isDestroyed()) view.webContents.close(); view = null; site = null; device = null; };
  const fit = () => { if (view && site && !view.webContents.isDestroyed()) view.webContents.setZoomFactor(zoomFor(site, size.width, size.height)); };
  return {
    open(key: unknown, d: Device) {
      const next = SITES.find((s) => s.key === key && !s.download), w = win(); if (!next || !w) return false;
      close(); site = next; device = { vendorId: Number(d?.vendorId), productId: Number(d?.productId) };
      const v = view = new WebContentsView({ webPreferences: { session: prepare(), contextIsolation: true, nodeIntegration: false, sandbox: true } }), wc = v.webContents;
      v.setBackgroundColor("#16181d"); v.setVisible(false); w.contentView.addChildView(v);
      wc.setWindowOpenHandler(({ url }) => { if (ok(url)) void wc.loadURL(url); else outside(url); return { action: "deny" }; });
      const guard = (e: { preventDefault(): void }, url: string) => { if (!ok(url)) { e.preventDefault(); outside(url); } };
      wc.on("will-navigate", (e, url) => guard(e, url)); wc.on("will-redirect", (e, url, _s, main) => { if (main) guard(e, url); });
      wc.on("dom-ready", fit); wc.on("did-navigate", fit);
      let failed = false;
      wc.on("did-start-navigation", (d) => { if (d.isMainFrame && !d.isSameDocument) failed = false; });
      wc.on("did-fail-load", (_e, code, _t, _u, main) => { if (main && code !== -3 && view === v) { failed = true; v.setVisible(false); say({ key: next.key, state: "error" }); } });
      wc.on("did-stop-loading", () => { if (view === v && !failed) { v.setVisible(true); say({ key: next.key, state: "ready" }); } });
      void wc.loadURL(next.url).catch(() => undefined);
      return true;
    },
    place(b: { x: number; y: number; width: number; height: number; shown: boolean }) {
      const n = (v: number) => Math.max(0, Math.round(Number(v) || 0)), changed = n(b.width) !== size.width || n(b.height) !== size.height; size = { width: n(b.width), height: n(b.height) };
      if (!view) return; view.setBounds({ x: n(b.x), y: n(b.y), width: size.width, height: b.shown ? size.height : 0 }); if (changed) fit();
    },
    reload() { view?.webContents.reload(); },
    close,
  };
}
