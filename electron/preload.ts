import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { CALL_NAMES, EVENT_NAMES, SEND_NAMES, type Bridge, type Reply } from "../src/shared/api";

const isIn = (list: readonly string[], name: string): boolean => list.includes(name);
/** Ekranın dışarıyla tek bağlantısı: yalnızca api.ts'te adı geçen kanallar kullanılabilir. */
const bridge: Bridge = {
  invoke: (channel, args) => (isIn(CALL_NAMES, channel) ? (ipcRenderer.invoke(channel, args) as Promise<Reply<unknown>>) : Promise.resolve({ ok: false, message: channel })),
  send: (channel, args) => {
    if (isIn(SEND_NAMES, channel)) ipcRenderer.send(channel, args);
  },
  on: (channel, listener) => {
    if (!isIn(EVENT_NAMES, channel)) return () => undefined;
    const heard = (_event: IpcRendererEvent, payload: unknown): void => listener(payload);
    ipcRenderer.on(channel, heard);
    return () => ipcRenderer.removeListener(channel, heard);
  },
};
contextBridge.exposeInMainWorld("uph", bridge);
