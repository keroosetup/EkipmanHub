export interface ReleaseFile {
  file: string;
  sha256: string;
  size: number;
}
/** Yayınlanan sürümün imzalı bilgisi. base: içinde çalışacağı motor (Electron ve node-hid sürümü). */
export interface Release {
  version: string;
  base: string;
  notes: string[];
  /** Açılmış uygulama dosyasının özeti. */
  inner: string;
  app: ReleaseFile;
  setup: ReleaseFile;
}
export interface UpdateState {
  state: "idle" | "checking" | "latest" | "loading" | "ready" | "setup" | "store" | "error";
  version?: string;
  notes?: string[];
  percent?: number;
}
export function newer(a: string, b: string): boolean {
  const parts = (v: string): number[] => v.split(".").map((x) => Number(x) || 0);
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < 3; i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}
