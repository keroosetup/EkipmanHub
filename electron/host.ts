import type { RawHid } from "../src/shared/types";

/** Başlatıcının (baslat.cjs) hazırladıkları: node-hid ve motor kurulu programdan, geri kalan her şey en yeni sürümden gelir. */
export interface Host {
  hid(): { devicesAsync(): Promise<RawHid[]> };
  /** asar dosyalarını paket değil düz dosya olarak gören fs. */
  fs: typeof import("node:fs");
  /** Motorun sürümü: "electron/node-hid". */
  base: string;
  /** İnen sürümlerin durduğu klasör. */
  dir: string;
  version: string;
}
declare global {
  var ekipman: Host;
}
export const host = globalThis.ekipman;
export const NAME = "EkipmanHub";
/** Kurulum programının kısayollara yazdığı kimlik; bildirimler ve görev çubuğu bununla eşleşir. */
export const APP_ID = "com.kokpit.app";
/** Önceki adla (Universal Peripheral Hub) saklanan ayarlar korunur. */
export const DATA_FOLDER = "Universal Peripheral Hub";
