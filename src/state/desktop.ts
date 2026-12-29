import type { Bridge, Calls, Events, Sends } from "../shared/api";
import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import { trouble } from "./log";

declare global {
  interface Window {
    uph?: Bridge;
  }
}
const bridge = (): Bridge | undefined => (typeof window === "undefined" ? undefined : window.uph);
/** Masaüstü programının içinde miyiz? Yalnızca tarayıcıda açılan geliştirme ekranında değildir. */
export const hasDesktop = (): boolean => bridge() !== undefined;

/** Windows tarafına iş verir; hata olursa anlaşılır bir cümleyle fırlatır. */
export async function call<K extends keyof Calls>(channel: K, ...args: Parameters<Calls[K]>): Promise<ReturnType<Calls[K]>> {
  const desktop = bridge();
  if (!desktop) throw new PlainError(tx("Bu özellik yalnızca masaüstü programında çalışır."));
  const reply = await desktop.invoke(channel, args);
  if (!reply.ok) {
    if (reply.detail) trouble(channel, reply.detail);
    throw new PlainError(reply.message);
  }
  return reply.value as ReturnType<Calls[K]>;
}
/** Başarısızlığı önemsiz olan iş: hata yerine yedek değer döner. */
export const tryCall = <K extends keyof Calls>(channel: K, fallback: ReturnType<Calls[K]>, ...args: Parameters<Calls[K]>): Promise<ReturnType<Calls[K]>> => call(channel, ...args).catch(() => fallback);
export function tell<K extends keyof Sends>(channel: K, ...args: Sends[K]): void {
  bridge()?.send(channel, args);
}
export function listen<K extends keyof Events>(channel: K, listener: (payload: Events[K]) => void): () => void {
  return bridge()?.on(channel, listener as (payload: unknown) => void) ?? (() => undefined);
}
