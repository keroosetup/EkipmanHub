import { tx } from "../shared/i18n";
import type { Transport } from "../shared/types";

/** Alıcı ↔ cihaz durumu. */
export type LinkState = "DISCONNECTED" | "DONGLE_ONLY_IDLE" | "CONNECTED_WIRELESS" | "CONNECTED_WIRED" | "UNKNOWN";
/**
 * `online`: sürücünün cihazdan yanıt alıp almadığı; null = sürücü yok, bilinmiyor.
 * Bilinmeyeni "bağlı" ya da "uykuda" diye göstermeyiz.
 */
export function linkState(input: { present: boolean; transport: Transport; online: boolean | null; connection?: "Wired" | "Wireless" | null }): LinkState {
  if (!input.present) return "DISCONNECTED";
  if (input.connection === "Wired" || input.transport === "usb-wired") return "CONNECTED_WIRED";
  if (input.transport === "bluetooth") return "CONNECTED_WIRELESS";
  if (input.transport === "dongle-24ghz" || input.connection === "Wireless") {
    if (input.online === true) return "CONNECTED_WIRELESS";
    if (input.online === false) return "DONGLE_ONLY_IDLE";
  }
  return "UNKNOWN";
}
export const LINK_TEXT: Record<LinkState, string> = {
  DISCONNECTED: tx("Bağlı değil"),
  DONGLE_ONLY_IDLE: tx("Alıcı takılı, cihaz kapalı veya uykuda"),
  CONNECTED_WIRELESS: tx("Kablosuz bağlı"),
  CONNECTED_WIRED: tx("Kabloyla bağlı"),
  UNKNOWN: tx("Takılı, durumu okunamıyor"),
};
