import { clean } from "../shared/clean";
import { errorText } from "../shared/errors";
import type { Trouble } from "../shared/reports";
import { saved } from "./storage";

/** Son hatalar yalnızca bu bilgisayarda durur; kullanıcı "Sorun bildir" raporunu kendisi göndermedikçe hiçbir yere gitmez. */
const MAX = 30;
let list: Trouble[] | null = null;
export const troubles = (): readonly Trouble[] => (list ??= saved.troubles.get());
export function trouble(where: string, error: unknown, now = Date.now()): void {
  const text = clean(`${where}: ${errorText(error)}`);
  const all = troubles();
  const old = all.find((x) => x.text === text);
  // Uyuyan cihaz 15 saniyede bir aynı hatayı verir: tek satırda sayılır.
  list = [...all.filter((x) => x !== old), { at: now, text, n: (old?.n ?? 0) + 1 }].slice(-MAX);
  saved.troubles.set(list);
}
export function watchErrors(): void {
  window.addEventListener("error", (e) => trouble("Ekran", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => trouble("Arka plan", e.reason));
}
