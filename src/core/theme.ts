/** Koyu (siyah), açık veya Windows'un seçimi. Seçim bu bilgisayarda saklanır. */
export type Theme = "light" | "dark" | "system";
const KEY = "uph.tema", os = () => window.matchMedia("(prefers-color-scheme: dark)");
export const readTheme = (): Theme => { try { const t = JSON.parse(localStorage.getItem(KEY) ?? '"dark"') as Theme; return t === "light" || t === "system" ? t : "dark"; } catch { return "dark"; } };
export const resolve = (t: Theme, darkOs: boolean): "light" | "dark" => (t === "system" ? (darkOs ? "dark" : "light") : t);
const paint = () => { document.documentElement.dataset.theme = resolve(readTheme(), os().matches); };
export function setTheme(t: Theme) { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* yalnızca bu açılışta geçerli olur */ } document.documentElement.dataset.theme = resolve(t, os().matches); window.uph?.theme(t); }
export function startTheme() { paint(); window.uph?.theme(readTheme()); os().addEventListener("change", paint); }
