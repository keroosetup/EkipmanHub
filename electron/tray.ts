import { app, Menu, nativeImage, Tray } from "electron";
import path from "node:path";
import type { Battery } from "../src/shared/battery";
import { pct, tx } from "../src/shared/i18n";
import { NAME } from "./host";

const SIZE = 16;
const MAX_DEVICES = 6;
/** Windows daha uzun ipucunu kabul etmez. */
const MAX_TIP = 127;
const line = (b: Battery): string => (b.charging ? tx("{0}: {1}, şarj oluyor", b.name, pct(b.percent)) : `${b.name}: ${pct(b.percent)}`);

/** Sağ alttaki simge: üstüne gelince ve sağ tıklayınca cihazların pilini gösterir. */
export class TrayIcon {
  private readonly tray: Tray | null;
  private batteries: readonly Battery[] = [];
  constructor(
    folder: string,
    private readonly open: () => void,
  ) {
    let tray: Tray | null = null;
    try {
      tray = new Tray(nativeImage.createFromPath(path.join(folder, "build", "tray.png")).resize({ width: SIZE, height: SIZE }));
      tray.on("click", open);
    } catch {
      // Sistem tepsisi olmayan ortam.
    }
    this.tray = tray;
    this.draw();
  }
  get available(): boolean {
    return this.tray !== null;
  }
  show(batteries: readonly Battery[]): void {
    this.batteries = batteries.slice(0, MAX_DEVICES);
    this.draw();
  }
  /** Dil değişince de çağrılır. */
  draw(): void {
    const lines = this.batteries.map(line);
    this.tray?.setToolTip([NAME, ...lines].join("\n").slice(0, MAX_TIP));
    this.tray?.setContextMenu(
      Menu.buildFromTemplate([
        ...lines.map((label) => ({ label, enabled: false })),
        ...(lines.length ? [{ type: "separator" as const }] : []),
        { label: tx("Pencereyi göster"), click: this.open },
        { label: tx("Çık"), click: () => app.quit() },
      ]),
    );
  }
  /** Simgenin yanında küçük bildirim. */
  say(title: string, content: string): void {
    this.tray?.displayBalloon({ title, content });
  }
}
