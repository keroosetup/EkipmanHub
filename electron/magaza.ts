import { spawn as run } from "node:child_process";
export type StoreAnswer = "yok" | "var" | "tamam" | "vazgecti" | "hata";
/** Store sürümündeki yardımcı program (native/magaza.c): yeni sürümü Windows'a sorar, kurulumu da Windows'a yaptırır. Çalışmazsa "hata" döner. */
export function askStore(file: string, args: string[], onPart: (percent: number) => void = () => {}, wait = 0, spawn = run): Promise<StoreAnswer> {
  return new Promise((done) => {
    let text = "", last: StoreAnswer = "hata", timer: ReturnType<typeof setTimeout> | undefined;
    const end = (a: StoreAnswer) => { clearTimeout(timer); done(a); };
    try {
      const p = spawn(file, args, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
      if (wait) timer = setTimeout(() => { p.kill(); end("hata"); }, wait);
      p.stdout.on("data", (d) => {
        text += String(d); const lines = text.split(/\r?\n/); text = lines.pop() ?? "";
        for (const l of lines) { const n = /^yuzde (\d{1,3})$/.exec(l); if (n) onPart(Math.min(100, Number(n[1]))); else if (/^(yok|var|tamam|vazgecti|hata)$/.test(l)) last = l as StoreAnswer; }
      });
      p.on("error", () => end("hata")); p.on("close", () => end(last));
    } catch { end("hata"); }
  });
}
