import { readdirSync, readFileSync, statSync } from "node:fs";
import { expect, test } from "vitest";
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : p.endsWith(".tsx") ? [p] : []; });
test("hiçbir ekranda koşula bağlı kanca yok (cihaz bağlanınca ekran çökmesin)", () => {
  for (const f of walk("src/ui")) expect([...readFileSync(f, "utf8").matchAll(/(&&|\|\||\?|:)\s*!?\s*use[A-Z]\w*\(/g)].map((m) => m[0]), f).toEqual([]);
});
