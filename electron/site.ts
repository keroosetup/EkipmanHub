import { session, shell, WebContentsView, type BrowserWindow, type Session, type WebContents } from "electron";
import type { SiteBox, SiteState } from "../src/shared/api";
import { pairKey, type UsbId } from "../src/shared/hex";
import { isCommon, onSite, SITES, zoomFor, type Site } from "../src/shared/sites";

/** Uygulamanın adı sayfalara gitmez: bazıları tarayıcı adına bakıp kendi masaüstü programını sanıyor. */
const APP_NAMES = / (?:Electron|EkipmanHub|ekipmanhub|universal-peripheral-hub)\/\S+/g;
const PROGRAM = /\.(exe|msi|msix|zip|rar|7z)$/i;
const BACKGROUND = "#16181d";
/** Kullanıcı başka sayfaya geçince eski yüklemenin iptali hata değildir. */
const ABORTED = -3;
const outside = (url: string): void => {
  if (/^(https:|mailto:)/.test(url)) void shell.openExternal(url);
};
const whole = (n: unknown): number => Math.max(0, Math.round(Number(n) || 0));

interface Open {
  site: Site;
  device: UsbId;
  view: WebContentsView;
  /** Sayfa açılamadı. */
  failed: boolean;
}
/**
 * Üreticinin ayar sayfasını uygulama penceresinin içinde açar. Sayfa ayrı bir oturumda çalışır:
 * uygulamanın dosyalarına ve verilerine ulaşamaz, yalnızca açılan cihazla USB HID üzerinden konuşur.
 */
export class SiteView {
  private open: Open | null = null;
  private size = { width: 0, height: 0 };
  private session: Session | null = null;
  private readonly granted = new Set<string>();
  constructor(
    private readonly window: () => BrowserWindow | null,
    private readonly say: (state: SiteState) => void,
    /** Store sürümünden program indirilmez. */
    private readonly fromStore = false,
  ) {}

  private readonly allowed = (url: string | undefined): boolean => !!this.open && !!url && onSite(this.open.site, url);
  private prepare(): Session {
    if (this.session) return this.session;
    const s = session.fromPartition("persist:ayar-sayfasi");
    this.session = s;
    s.setUserAgent(s.getUserAgent().replace(APP_NAMES, ""));
    s.setPermissionCheckHandler((_contents, permission, origin) => permission === "hid" && this.allowed(origin));
    s.setPermissionRequestHandler((_contents, permission, done, details) => done((permission as string) === "hid" && this.allowed(details.requestingUrl)));
    s.setDevicePermissionHandler(({ deviceType, origin, device }) => {
      if (deviceType !== "hid" || !this.allowed(origin)) return false;
      const key = pairKey(device as UsbId);
      return this.granted.has(key) || (!!this.open && key === pairKey(this.open.device));
    });
    // "Bağlan"a basınca tarayıcıdaki seçim penceresi yerine, açılan cihaz kendiliğinden seçilir.
    s.on("select-hid-device", (event, { deviceList }, done) => {
      event.preventDefault();
      const now = this.open;
      const own = now && deviceList.find((d) => pairKey(d) === pairKey(now.device));
      const pick = own ?? (now && isCommon(now.site) ? undefined : deviceList[0]);
      if (pick) this.granted.add(pairKey(pick));
      else if (now) this.say({ key: now.site.key, state: "no-device" });
      done(pick?.deviceId);
    });
    if (this.fromStore) {
      s.on("will-download", (event, item) => {
        if (PROGRAM.test(item.getFilename())) event.preventDefault();
      });
    }
    return s;
  }

  show(key: string, device: UsbId): boolean {
    const site = SITES.find((s) => s.key === key && !s.download);
    const window = this.window();
    if (!site || !window) return false;
    this.close();
    const view = new WebContentsView({ webPreferences: { session: this.prepare(), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    const now: Open = { site, view, device: { vendorId: Number(device.vendorId), productId: Number(device.productId) }, failed: false };
    this.open = now;
    view.setBackgroundColor(BACKGROUND);
    view.setVisible(false);
    window.contentView.addChildView(view);
    this.watch(now, view.webContents);
    void view.webContents.loadURL(site.url).catch(() => undefined);
    return true;
  }
  private watch(now: Open, contents: WebContents): void {
    const { site, view } = now;
    const fail = (): void => {
      if (this.open !== now) return;
      now.failed = true;
      view.setVisible(false);
      this.say({ key: site.key, state: "error" });
    };
    const guard = (event: { preventDefault(): void }, url: string): void => {
      if (this.allowed(url)) return;
      event.preventDefault();
      outside(url);
    };
    contents.setWindowOpenHandler(({ url }) => {
      if (this.allowed(url)) void contents.loadURL(url).catch(() => undefined);
      else outside(url);
      return { action: "deny" };
    });
    contents.on("will-navigate", (event) => guard(event, event.url));
    contents.on("will-redirect", (event) => {
      if (event.isMainFrame) guard(event, event.url);
    });
    contents.on("dom-ready", () => this.fit());
    contents.on("did-navigate", () => this.fit());
    contents.on("did-start-navigation", ({ isMainFrame, isSameDocument }) => {
      if (isMainFrame && !isSameDocument) now.failed = false;
    });
    contents.on("did-fail-load", (_event, code, _text, _url, isMainFrame) => {
      if (isMainFrame && code !== ABORTED) fail();
    });
    contents.on("did-stop-loading", () => {
      if (this.open !== now || now.failed) return;
      view.setVisible(true);
      this.say({ key: site.key, state: "ready" });
    });
    contents.on("render-process-gone", fail);
  }
  private fit(): void {
    const now = this.open;
    if (now && !now.view.webContents.isDestroyed()) now.view.webContents.setZoomFactor(zoomFor(now.site, this.size.width, this.size.height));
  }
  /** Sayfa ekrandaki kutunun üstüne oturur. Menü veya pencere açıkken kenara çekilir: boyu değişmediği için sayfa bozulmaz. */
  place(box: SiteBox): void {
    const width = whole(box.width);
    const height = whole(box.height);
    const resized = width !== this.size.width || height !== this.size.height;
    this.size = { width, height };
    if (!this.open) return;
    this.open.view.setBounds({ x: box.shown ? whole(box.x) : -width - 100, y: whole(box.y), width, height });
    if (resized) this.fit();
  }
  reload(): void {
    const now = this.open;
    if (!now) return;
    if (now.failed) void now.view.webContents.loadURL(now.site.url).catch(() => undefined);
    else now.view.webContents.reload();
  }
  close(): void {
    const now = this.open;
    if (!now) return;
    this.open = null;
    const window = this.window();
    if (window) window.contentView.removeChildView(now.view);
    if (!now.view.webContents.isDestroyed()) now.view.webContents.close();
  }
}
