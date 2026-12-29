import { tx } from "../shared/i18n";
import type { Macro, MacroEvent } from "../shared/types";

export const MAX_STEPS = 64;
export const MAX_DELAY = 10_000;
const CLOSE_DELAY = 10;
/** Kayıt sırasında basılı kalan tuşları kapatır: makro bir tuşu asla basılı bırakmaz. */
export function closeOpenKeys(events: readonly MacroEvent[]): MacroEvent[] {
  const open = new Set<string>();
  for (const e of events) {
    if (e.type === "down") open.add(e.key);
    else open.delete(e.key);
  }
  return [...events, ...[...open].map((key): MacroEvent => ({ type: "up", key, delayMs: CLOSE_DELAY }))];
}
/** Boştaki ilk "Makro N" adı. */
export function nextName(list: readonly Pick<Macro, "name">[]): string {
  for (let n = 1; ; n++) {
    const name = tx("Makro {0}", n);
    if (!list.some((m) => m.name === name)) return name;
  }
}
export const clampDelay = (ms: number): number => Math.min(MAX_DELAY, Math.max(0, Math.round(ms || 0)));

/** Zaman çizelgesi: her tuşun basılı kaldığı aralıklar. */
export interface Press {
  key: string;
  from: number;
  to: number;
}
export function timeline(events: readonly MacroEvent[]): { total: number; presses: Press[] } {
  let total = 0;
  const open = new Map<string, Press>();
  const presses: Press[] = [];
  for (const e of events) {
    total += e.delayMs;
    if (e.type === "down") {
      const press = { key: e.key, from: total, to: total };
      open.set(e.key, press);
      presses.push(press);
      continue;
    }
    const press = open.get(e.key);
    if (press) press.to = total;
    open.delete(e.key);
  }
  for (const press of open.values()) press.to = total;
  return { total, presses };
}
