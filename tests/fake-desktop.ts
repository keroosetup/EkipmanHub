import { vi } from "vitest";
import type { Calls, Events, Reply } from "../src/shared/api";

type Answers = { [K in keyof Calls]?: (...args: Parameters<Calls[K]>) => unknown };
const DEFAULTS: Answers = {
  "hid:list": () => [],
  "products:list": () => [],
  "update:info": () => ({ version: "2.0.0", now: { state: "idle" }, store: false }),
  gate: () => true,
  "sound:start": () => null,
  "front:apps": () => [],
};
/** Windows tarafının yerine geçer: çağrılar kaydedilir, cevaplar testten verilir, olaylar elle yollanır. */
export function fakeDesktop(answers: Answers = {}) {
  const calls: [string, ...unknown[]][] = [];
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  const table: Record<string, ((...args: never[]) => unknown) | undefined> = { ...DEFAULTS, ...answers };
  const bridge = {
    invoke: async (channel: string, args: unknown[]): Promise<Reply<unknown>> => {
      calls.push([channel, ...args]);
      try {
        return { ok: true, value: await table[channel]?.(...(args as never[])) };
      } catch (e) {
        return { ok: false, message: (e as Error).message };
      }
    },
    send: (channel: string, args: unknown[]) => void calls.push([channel, ...args]),
    on: (channel: string, listener: (payload: unknown) => void) => {
      const set = listeners.get(channel) ?? new Set();
      listeners.set(channel, set.add(listener));
      return () => void set.delete(listener);
    },
  };
  const storage = new Map<string, string>([["uph.lang", '"tr"']]);
  vi.stubGlobal("window", { uph: bridge, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) });
  return {
    calls,
    storage,
    answers: table as Answers,
    emit: <K extends keyof Events>(channel: K, payload: Events[K]): void => listeners.get(channel)?.forEach((f) => f(payload)),
  };
}
export const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
