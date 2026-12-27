/** Yayınlanan sürümün imzalı bilgisi. base: içinde çalışacağı motor (Electron ve node-hid sürümü). */
export interface Release { version: string; base: string; notes: string[]; /** Açılmış uygulama dosyasının özeti. */ inner: string; app: { file: string; sha256: string; size: number }; setup: { file: string; sha256: string; size: number } }
export type UpdateState = { state: "idle" | "checking" | "latest" | "loading" | "ready" | "setup" | "store" | "error"; version?: string; notes?: string[]; percent?: number };
export const newer = (a: string, b: string): boolean => { const n = (v: string) => v.split(".").map((x) => Number(x) || 0), x = n(a), y = n(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };
