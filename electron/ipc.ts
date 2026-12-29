import { ipcMain } from "electron";
import type { Calls, Reply, Sends } from "../src/shared/api";
import { errorText, PlainError } from "../src/shared/errors";
import { tx } from "../src/shared/i18n";

type Answer<K extends keyof Calls> = ReturnType<Calls[K]>;
/** Ekrandan gelen iş. Hata ekrana ham çıkmaz: anlaşılır bir cümle ve kayıt için ayrıntı döner. */
export function handle<K extends keyof Calls>(channel: K, job: (...args: Parameters<Calls[K]>) => Answer<K> | Promise<Answer<K>>): void {
  ipcMain.handle(channel, async (_event, args: unknown): Promise<Reply<Answer<K>>> => {
    try {
      return { ok: true, value: await job(...((Array.isArray(args) ? args : []) as Parameters<Calls[K]>)) };
    } catch (e) {
      if (e instanceof PlainError) return { ok: false, message: e.message, ...(e.cause === undefined ? {} : { detail: errorText(e.cause) }) };
      return { ok: false, message: tx("Windows bu işi yapamadı. Yeniden dene."), detail: errorText(e) };
    }
  });
}
/** Cevap beklemeyen haber. */
export function receive<K extends keyof Sends>(channel: K, listener: (...args: Sends[K]) => void): void {
  ipcMain.on(channel, (_event, args: unknown) => {
    try {
      listener(...((Array.isArray(args) ? args : []) as Sends[K]));
    } catch (e) {
      console.error(channel, errorText(e));
    }
  });
}
