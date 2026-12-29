import { getCut, loadCuts, saveCut } from "../electron/products/cut-store";
import { fineModel, forgetModel } from "../electron/products/photo-model";
import { cutBackground } from "../src/photo/cutout";
import { dropPale, paleRim, smoothEdge } from "../src/photo/edges";
import { choose, fitMask, NET, onlyProduct, score, type Shape, unsure, settle } from "../src/photo/isolate";
import { mkdtemp, readdir, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

type Px = [number, number, number, number];
const W: Px = [255, 255, 255, 255],
  K: Px = [20, 20, 20, 255];
const img = (w: number, h: number, f: (x: number, y: number) => Px) => {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.set(f(x, y), (y * w + x) * 4);
  return p;
};
const inside = (x: number, y: number, a: number, b: number, c: number, d: number) => x >= a && x < b && y >= c && y < d;
const at = (p: Uint8ClampedArray, w: number, x: number, y: number) => p[(y * w + x) * 4 + 3]!;
const shape = (o: Partial<Shape> = {}): Shape => ({ parts: 1, area: 0.3, touch: 0, solid: 0.85, wide: 1, ...o });

test("üründen ayrı duran ikon, alıcı ve tuş kapağı silinir; kulaklığın iki teki kalır", () => {
  const p = img(100, 100, (x, y) => (inside(x, y, 10, 80, 30, 60) || inside(x, y, 85, 95, 5, 15) || inside(x, y, 20, 50, 80, 88) ? K : W));
  cutBackground(p, 100, 100);
  expect(onlyProduct(p, 100, 100, 0.3)).toMatchObject({ parts: 1, touch: 0 });
  expect([at(p, 100, 40, 45), at(p, 100, 90, 10), at(p, 100, 30, 84), at(p, 100, 1, 1)]).toEqual([255, 0, 0, 0]);
  const e = img(100, 100, (x, y) => (inside(x, y, 10, 40, 30, 60) || inside(x, y, 60, 88, 30, 60) ? K : W));
  cutBackground(e, 100, 100);
  expect(onlyProduct(e, 100, 100, 0.12).parts).toBe(2);
});
test("modelin kaba maskesi ürünün gerçek kenarına oturur", () => {
  const S = 400,
    p = img(S, S, (x, y) => (inside(x, y, 100, 300, 100, 300) ? [200, 30, 30, 255] : [40, 60, (x * 7 + y * 3) % 40, 255])),
    m = new Float32Array(NET * NET);
  // Maske bilerek 3 nokta taşkın ve yumuşak.
  for (let y = 0; y < NET; y++)
    for (let x = 0; x < NET; x++) {
      const d = Math.max(77 - x, x - 242, 77 - y, y - 242);
      m[y * NET + x] = Math.min(1, Math.max(0, 0.5 - d / 6));
    }
  const a = fitMask(m, p, S, S);
  expect(a[200 * S + 200]).toBeGreaterThan(0.95);
  expect(a[200 * S + 104]).toBeGreaterThan(0.8);
  expect(a[200 * S + 90]).toBeLessThan(0.2);
  expect(a[20 * S + 20]).toBe(0);
});
test("aday seçimi: temiz fotoğraf sahneli olanı, bütün ürün yarım olanı ve afişi yener", () => {
  const s = (o: Partial<Shape>, clean: boolean) => ({ shape: shape(o), clean });
  const list = [s({ touch: 0.4, area: 0.6 }, true), s({}, false), s({ solid: 1, area: 0.7 }, true), s({}, true)];
  expect(choose(list, 0.3)).toBe(list[3]);
  expect(choose(list.slice(0, 3), -0.7)).toBe(list[1]);
  expect(score(shape({ solid: 0.97, wide: 3.4, touch: 0.3 }), true)).toBeGreaterThan(0.75);
  expect(choose([s({ parts: 4, area: 0.04, solid: 0.3 }, false)], -0.7)).toBeNull();
});
test("kenarda kalan beyaz zemin silinir, beyaz ürünün kendisi korunur", () => {
  const w = 60,
    raw = img(w, w, (x, y) => (inside(x, y, 10, 30, 10, 50) ? [240, 190, 20, 255] : inside(x, y, 30, 42, 10, 50) ? [246, 246, 246, 255] : W)),
    p = new Uint8ClampedArray(raw);
  for (let i = 0; i < w * w; i++) if (!inside(i % w, (i / w) | 0, 10, 42, 10, 50)) p[i * 4 + 3] = 0;
  expect(paleRim(p, w, w)).toBeGreaterThan(0.12);
  const mask = new Float32Array(w * w).map((_, i) => (inside(i % w, (i / w) | 0, 10, 30, 10, 50) ? 1 : 0)),
    a = new Uint8ClampedArray(p);
  expect(dropPale(a, mask, raw)).toBe(true);
  expect([at(a, w, 20, 30), at(a, w, 38, 30)]).toEqual([255, 0]);
  const all = mask.map((_, i) => (inside(i % w, (i / w) | 0, 10, 42, 10, 50) ? 1 : 0)),
    b = new Uint8ClampedArray(p);
  b[(30 * w + 38) * 4 + 3] = 0;
  dropPale(b, all, raw);
  expect(at(b, w, 38, 30)).toBe(255);
});
test("hazır görseller diskte saklanır, eski yöntemin klasörü silinir", async () => {
  const d = await mkdtemp(path.join(tmpdir(), "uph-"));
  await mkdir(path.join(d, "hazir"));
  await writeFile(path.join(d, "hazir", "x"), "eski");
  await saveCut(d, "360:a", "data:image/webp;base64,AA");
  await saveCut(d, "1400:a", "data:image/webp;base64,BB");
  await saveCut(d, "360:b", "http://kötü");
  expect([await getCut(d, "360:a"), await getCut(d, "360:b"), await getCut(d, "yok")]).toEqual(["data:image/webp;base64,AA", null, null]);
  expect(await loadCuts(d)).toEqual({ "1400:a": "data:image/webp;base64,BB" });
  await new Promise((r) => setTimeout(r, 100));
  expect(await readdir(d)).toEqual(["hazir4"]);
});
test("model kararsızsa ölçü yükselir, emin olduğunda düşük kalır", async () => {
  const n = 320,
    make = (f: (x: number, y: number) => number) => Float32Array.from({ length: n * n }, (_, i) => f(i % n, (i / n) | 0));
  const inside = (x: number, y: number) => x > 60 && x < 260 && y > 100 && y < 220;
  expect(unsure(make((x, y) => (inside(x, y) ? 0.99 : 0.01)))).toBeLessThan(0.045);
  expect(unsure(make((x, y) => (inside(x, y) ? (x < 160 ? 1 : 0.55) : 0)))).toBeGreaterThan(0.045);
  expect(unsure(new Float32Array(n * n))).toBe(0);
});
test("kenar düzeltme: kırıntı gider, kenar yumuşar, içerisi değişmez", async () => {
  const w = 80,
    p = img(w, w, (x, y) => (inside(x, y, 20, 60, 20, 60) ? [200, 40, 40, 255] : x === 40 && y > 14 && y < 20 ? [255, 255, 255, 255] : [0, 0, 0, 0]));
  smoothEdge(p, w, w);
  const at = (x: number, y: number) => [...p.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];
  expect(at(40, 16)[3]).toBe(0);
  expect(at(40, 40)).toEqual([200, 40, 40, 255]);
  expect(at(20, 40)[3]).toBeGreaterThan(100);
  expect(at(20, 40)[3]).toBeLessThan(256);
  expect(at(17, 40)[3]).toBe(0);
});
test("iki model: ayrıntılı olan eminse onun, değilse hızlı olanın sözü geçer; ikisi de kararsızsa fotoğraf gösterilmez", async () => {
  const a = Float32Array.from([1, 1, 0, 0]),
    b = Float32Array.from([0, 0, 1, 1]);
  expect(settle({ a, doubt: 0.02 }, { a: b, doubt: 0.01 })).toBe(b);
  expect(settle({ a, doubt: 0.02 }, { a: b, doubt: 0.3 })).toBe(a);
  expect(settle({ a, doubt: 0.2 }, { a: b, doubt: 0.2 })).toBeNull();
  expect(settle({ a, doubt: 0.2 }, null)).toBeNull();
  expect(settle({ a, doubt: 0.06 }, { a: a.slice(), doubt: 0.06 })).not.toBeNull();
});
test("ayrıntılı model: özeti tutmayan dosya kullanılmaz, inen dosya saklanır", async () => {
  const { gzipSync } = await import("node:zlib"),
    { createHash } = await import("node:crypto");
  const d = await mkdtemp(path.join(tmpdir(), "uph-")),
    gz = gzipSync(Buffer.from("model")),
    sha256 = createHash("sha256").update(gz).digest("hex");
  let n = 0;
  const get = async () => {
      n++;
      return new Response(gz);
    },
    m = { url: "https://x", file: "m.gz", sha256 };
  forgetModel();
  expect(await fineModel(d, get, { ...m, sha256: "0" })).toBeNull();
  forgetModel();
  expect((await fineModel(d, get, m))!.toString()).toBe("model");
  forgetModel();
  expect((await fineModel(d, get, m))!.toString()).toBe("model");
  expect(n).toBe(2);
  forgetModel();
});
