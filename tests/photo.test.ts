import { parsePage } from "../electron/products/shop-list";
import { cutBackground } from "../src/photo/cutout";
import { audioDevices } from "../src/shared/audio-devices";
import { inColor, matchProduct, swatch } from "../src/shared/products";
import { expect, test } from "vitest";

const img = (w: number, h: number, f: (x: number, y: number) => number[]) => {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.set(f(x, y), (y * w + x) * 4);
  return p;
};
const box = (x: number, y: number) => x >= 10 && x < 30 && y >= 10 && y < 30,
  W = [255, 255, 255, 255];
test("beyaz arka plan silinir, ürünün içindeki beyaz kalır", () => {
  const p = img(40, 40, (x, y) => (box(x, y) ? (x > 15 && x < 25 && y > 15 && y < 25 ? W : [20, 20, 20, 255]) : W));
  expect(cutBackground(p, 40, 40)).toBe(true);
  const a = (x: number, y: number) => p[(y * 40 + x) * 4 + 3];
  expect([a(0, 0), a(35, 5), a(12, 12), a(20, 20)]).toEqual([0, 0, 255, 255]);
});
test("saydam, koyu arka planlı veya beyazda kaybolan resme dokunulmaz", () => {
  for (const f of [(x: number, y: number) => (box(x, y) ? [20, 20, 20, 255] : [0, 0, 0, 0]), (x: number, y: number) => (box(x, y) ? W : [30, 30, 30, 255]), () => W]) {
    const p = img(40, 40, f),
      b = p.slice();
    expect(cutBackground(p, 40, 40)).toBe(false);
    expect(p).toEqual(b);
  }
});
test("W65 renkleri mağaza verisinden okunur", () => {
  const u = (n: string) => `https://cdn.shopify.com/${n}.png`,
    v = (id: number, option1: string) => ({ id, option1 });
  const [p] = parsePage({
    products: [
      {
        title: "Wraith W65 Klavye (Manyetik Switch / HE)",
        vendor: "Wraith Esports",
        product_type: "Keyboard",
        handle: "w65",
        options: [{ name: "Renk" }],
        variants: [v(1, "Phantom White"), v(2, "Cyber Blue [Ön Sipariş]"), v(3, "Stealth Black")],
        images: [
          { id: 9, src: u("w"), variant_ids: [1] },
          { id: 8, src: u("m"), variant_ids: [2] },
          { id: 7, src: u("s"), variant_ids: [3] },
        ],
      },
    ],
  });
  expect(p!.colors!.map((c) => c.name)).toEqual(["Phantom White", "Cyber Blue", "Stealth Black"]);
  expect(inColor(p!, "Cyber Blue").image).toBe(u("m"));
  expect(inColor(p!, undefined).image).toBe(u("w"));
  expect(p!.colors!.map((c) => swatch(c.name))).toEqual(["#f4f4f2", "#3b82d9", "#17181b"]);
  expect(["Gümüş", "Mor"].map(swatch)).toEqual(["#b9bec6", "#8a5cc9"]);
});
test("FIFINE bulunur, EvoX çıkmaz, ses kartı kulaklık sayılmaz", () => {
  const P = (title: string, vendor: string, type: string) => ({ title, vendor, type, image: "x", handle: title }),
    l = [P("FIFINE AmpliGame H13 USB Wired RGB Headset", "FIFINE", "Headset"), P("FIFINE AmpliGame H6 Headset", "FIFINE", "Headset"), P("Wraith EvoX IEM Kulaklık", "Wraith Esports", "Headphone")];
  expect(matchProduct(l, { name: "Fifine H13 Headset", brand: "FIFINE", category: "audio" })?.title).toContain("H13");
  expect(matchProduct(l, { name: "Wraith EvoX", brand: "Wraith", category: "audio" })).toBeNull();
  expect(matchProduct(l, { name: "Fifine H12", brand: "FIFINE", category: "audio" })).toBeNull();
  const a = (label: string) => audioDevices([{ kind: "audiooutput", deviceId: "x", label }]).length;
  expect([a("Hoparlör (EVO 4) (2708:0006)"), a("Speakers (Scarlett 2i2 USB) (1235:8210)"), a("Kulaklık (fifine Headset) (3142:0a13)")]).toEqual([0, 0, 1]);
});
test("gölge saydam siyaha döner, gri ürün silinmez", () => {
  const p = img(80, 80, (x, y) => {
    if (x >= 20 && x < 60 && y >= 20 && y < 50) return [47, 111, 196, 255];
    const d = Math.max(0, x - 59, 20 - x, y - 49, 20 - y),
      v = y >= 45 ? Math.min(255, 200 + d * 3) : 255;
    return [v, v, v, 255];
  });
  expect(cutBackground(p, 80, 80)).toBe(true);
  const at = (x: number, y: number) => [...p.slice((y * 80 + x) * 4, (y * 80 + x) * 4 + 4)];
  expect(at(40, 30)).toEqual([47, 111, 196, 255]);
  const s = at(40, 56);
  expect(s[0]).toBe(0);
  expect(s[3]).toBeLessThan(70);
  expect(s[3]).toBeGreaterThan(0);
  const g = img(80, 80, (x, y) => (x >= 20 && x < 60 && y >= 20 && y < 60 ? [233, 233, 234, 255] : W));
  expect(cutBackground(g, 80, 80)).toBe(true);
  expect(g[(40 * 80 + 40) * 4 + 3]).toBe(255);
});
test("beyaz mouse beyaz zeminde delinmez, koyu üründe beyaz çizgi kalmaz", () => {
  const p = img(80, 80, (x, y) => (x >= 20 && x < 60 && y >= 15 && y < 65 ? [243 + (y % 3), 243, 243, 255] : W));
  expect(cutBackground(p, 80, 80)).toBe(true);
  expect([p[(20 * 80 + 40) * 4 + 3], p[(60 * 80 + 25) * 4 + 3], p[3]]).toEqual([255, 255, 0]);
  const k = img(80, 80, (x, y) => {
    const e = Math.min(x - 20, 59 - x, y - 20, 59 - y);
    return e < 0 ? W : e === 0 ? [150, 150, 150, 255] : [12, 12, 12, 255];
  });
  cutBackground(k, 80, 80);
  for (let i = 0; i < k.length; i += 4) if (k[i + 3]! > 0) expect(k[i]).toBeLessThan(20);
});
test("kulaklık bandının içindeki beyazlık yalnızca kulaklıkta silinir", () => {
  const f = (x: number, y: number) => (box((x * 40) / 80, (y * 40) / 80) && !(x > 28 && x < 52 && y > 28 && y < 52) ? [20, 20, 20, 255] : W),
    a = img(80, 80, f),
    b = img(80, 80, f),
    mid = (40 * 80 + 40) * 4 + 3;
  cutBackground(a, 80, 80, true);
  cutBackground(b, 80, 80);
  expect([a[mid], b[mid]]).toEqual([0, 255]);
});
