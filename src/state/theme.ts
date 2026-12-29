import { tell } from "./desktop";
import { saved, type Theme } from "./storage";

/** Koyu (siyah), açık veya Windows'un seçimi. Seçim bu bilgisayarda saklanır. */
export type { Theme };
const systemDark = (): MediaQueryList => window.matchMedia("(prefers-color-scheme: dark)");
export const resolveTheme = (theme: Theme, dark: boolean): "light" | "dark" => (theme === "system" ? (dark ? "dark" : "light") : theme);
let chosen: Theme = "dark";
const paint = (): void => {
  document.documentElement.dataset.theme = resolveTheme(chosen, systemDark().matches);
};
export const currentTheme = (): Theme => chosen;
export function setTheme(theme: Theme): void {
  chosen = theme;
  saved.theme.set(theme);
  paint();
  tell("theme", theme);
}
export function startTheme(): void {
  chosen = saved.theme.get();
  paint();
  tell("theme", chosen);
  systemDark().addEventListener("change", paint);
}
