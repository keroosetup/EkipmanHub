/** Son hatalar yalnızca bu bilgisayarda durur; kullanıcı "Sorun bildir" raporunu kendisi göndermedikçe hiçbir yere gitmez. */
export interface Trouble { at: number; text: string; n: number }
const KEY = "uph.hatalar", MAX = 30;
/** Kullanıcı adı, dosya ve cihaz yolu, uzun seri numarası rapora girmez. */
export const clean = (t: string): string => t.replace(/\\\\[?.]\\\S+/g, "[cihaz yolu]").replace(/(file:\/\/\/?)?[a-z]:[\\/][^\n"')]*/gi, "[dosya]").replace(/\{?[0-9a-f]{8}-[0-9a-f-]{27}\}?/gi, "[kimlik]").replace(/\b(?=\w*\d)[A-Z0-9]{12,}\b/g, "[seri]").replace(/[\w.+-]+@[\w-]+\.\w+/g, "[e-posta]").replace(/\s+/g, " ").trim().slice(0, 240);
const read = (): Trouble[] => { try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(x) ? (x as Trouble[]) : []; } catch { return []; } };
let list: Trouble[] | null = null;
export const troubles = (): readonly Trouble[] => (list ??= read());
export function trouble(where: string, error: unknown, now = Date.now()): void {
  const text = clean(`${where}: ${error instanceof Error ? error.message : String(error)}`), old = troubles().find((x) => x.text === text);
  // Uyuyan cihaz 15 saniyede bir aynı hatayı verir: tek satırda sayılır.
  list = [...troubles().filter((x) => x !== old), { at: now, text, n: (old?.n ?? 0) + 1 }].slice(-MAX);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* depolama yok */ }
}
export function watch(): void {
  window.addEventListener("error", (e) => trouble("Ekran", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => trouble("Arka plan", e.reason));
}
