import { BrowserWindow, dialog } from "electron";
import path from "node:path";
import type { Events } from "../src/shared/api";
import { tx } from "../src/shared/i18n";
import { NAME } from "./host";

const SIZE = { width: 1280, height: 820, minWidth: 980, minHeight: 640 } as const;
/** Ekran bu sürede hazır olmazsa pencere yine de açılır. */
const SHOW_LIMIT = 3000;
const CRASH_WINDOW = 60_000;
const MAX_CRASHES = 3;

export interface WindowOptions {
  /** Programın dosyaları (dist klasörünün üstü). */
  app: string;
  /** Bilgisayarla birlikte açıldı: pencere gösterilmez, simgede bekler. */
  quiet: boolean;
  /** Pencere kapanınca uygulama arkada sürsün mü? */
  stays(): boolean;
  /** Pencere kapatıldı ama uygulama sürüyor. */
  onHide(): void;
  onClosed(): void;
  /** Ekran çöktü veya yenilenecek: ses ve sayfa bağlantıları önce bırakılır. */
  release(): Promise<void>;
}
/** Uygulamanın tek penceresi. */
export class MainWindow {
  private window: BrowserWindow | null = null;
  private quiet: boolean;
  private crashes: number[] = [];
  constructor(private readonly o: WindowOptions) {
    this.quiet = o.quiet;
  }
  /** Açık pencere; kapandıysa null. */
  get current(): BrowserWindow | null {
    return this.window && !this.window.isDestroyed() ? this.window : null;
  }
  get focused(): boolean {
    return this.current?.isFocused() ?? false;
  }
  send<K extends keyof Events>(channel: K, payload: Events[K]): void {
    const contents = this.current?.webContents;
    if (contents && !contents.isDestroyed()) contents.send(channel, payload);
  }
  /** Ekrandaki bir işlevi çağırır; kullanıcı düğmeye basmış gibi sayılır (ses yakalama bunu ister). */
  run(code: string): Promise<unknown> {
    const contents = this.current?.webContents;
    return contents ? contents.executeJavaScript(code, true) : Promise.reject(new Error("Pencere yok"));
  }
  open(): void {
    if (this.current) return;
    const window = new BrowserWindow({
      ...SIZE,
      backgroundColor: "#000000",
      title: NAME,
      show: false,
      autoHideMenuBar: true,
      icon: path.join(this.o.app, "build", "icon.png"),
      webPreferences: {
        preload: path.join(this.o.app, "dist-electron", "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        // Pencere arkadayken de ses modu ve mikrofon takılmadan çalışır.
        backgroundThrottling: false,
        autoplayPolicy: "no-user-gesture-required",
      },
    });
    this.window = window;
    const contents = window.webContents;
    window.on("close", (event) => {
      if (!this.o.stays()) return;
      event.preventDefault();
      window.hide();
      this.o.onHide();
    });
    window.on("closed", () => {
      if (this.window === window) this.window = null;
      this.o.onClosed();
    });
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", (event) => event.preventDefault());
    contents.on("render-process-gone", (_event, { reason }) => {
      if (reason !== "clean-exit") void this.recover(reason);
    });
    void window.loadFile(path.join(this.o.app, "dist", "index.html"));
    setTimeout(() => this.ready(), SHOW_LIMIT);
  }
  /** Ekran çizildi: pencere, kartlar ve görseller hazırken görünür. */
  ready(): void {
    const window = this.current;
    if (window && !this.quiet && !window.isVisible()) window.show();
  }
  /** Kullanıcı istedi: pencere yoksa açılır, varsa öne gelir. */
  show(): void {
    this.quiet = false;
    if (!this.current) this.open();
    const window = this.current;
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }
  async reload(): Promise<void> {
    await this.o.release();
    this.current?.webContents.reload();
  }
  /** Ekran çökerse kendiliğinden yeniden açılır; üst üste çökerse kullanıcıya söylenir. */
  private async recover(reason: string): Promise<void> {
    console.error("Ekran kapandı:", reason);
    const now = Date.now();
    this.crashes = [...this.crashes.filter((at) => now - at < CRASH_WINDOW), now];
    if (this.crashes.length <= MAX_CRASHES) {
      await this.reload();
      return;
    }
    await this.o.release();
    const window = this.current;
    const message = tx("EkipmanHub'ın ekranı açılamıyor. Bilgisayarı yeniden başlatıp dene.");
    if (window) await dialog.showMessageBox(window, { type: "error", title: NAME, message });
  }
}
