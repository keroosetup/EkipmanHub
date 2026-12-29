import { createR47, InstantMemory, r47Encode, R47_EFFECTS, rampage } from "../src/drivers/rampage";
import { brandHasDriver } from "../src/shared/driver-brands";
import { groupDevices } from "../src/shared/enumerate";
import { siteFor, SITES } from "../src/shared/sites";
import { type Device } from "../src/shared/types";
import { expect, test } from "vitest";

(globalThis as { window?: unknown }).window ??= globalThis;
/** Bellek düzeni smx-r47-studio'daki gerçek fabrika dökümünden. */
const R47 = "5a03a54010fa3010 2122232425062020 350000200a68cdf2 113f0600a07f0100 f0ff0f00f0ff0f00 ffff0f00ff707050 3f00ff0000000000 de3c0b000000f70f";
const BLINK = "5a03a54014fa3014 2122232425202020 260000200836bcdf 183f1400a07f0000 f0ff0f00f0ff0f00 ffff0f00ff707050 3f00ff3f00000000 00000a0000000030";
const bytes = (s: string) => [...s.replace(/ /g, "")].reduce<number[]>((a, _, i, c) => (i % 2 ? a : [...a, parseInt(c[i]! + c[i + 1]!, 16)]), []);
/** Yongayı taklit eder: hazırla (3), yaz (9), oku (5). */
function fake(productId: number, productName: string, image: string, opt: { reject?: boolean; id?: boolean } = {}) {
  const mem = new Uint8Array(0x1000);
  mem.set(bytes(image));
  const stage = new Map<number, number>(),
    written = new Set<number>();
  let reply = 0;
  const dev = {
    vendorId: 0x30fa,
    productId,
    productName,
    opened: false,
    collections: [{ usagePage: 0xff01, usage: 1, inputReports: [], outputReports: [], featureReports: [{ reportId: 7, items: [{ reportSize: 8, reportCount: 7 }] }], children: [] }],
    open: async () => {
      dev.opened = true;
    },
    close: async () => {
      dev.opened = false;
    },
    addEventListener() {},
    removeEventListener() {},
    sendReport: async () => {
      throw new Error("çıkış raporu gönderilmemeli");
    },
    sendFeatureReport: async (id: number, data: BufferSource) => {
      const b = new Uint8Array(data instanceof ArrayBuffer ? data : (data as Uint8Array).buffer.slice(0));
      expect([id, b.length]).toEqual([7, 7]);
      if (b[0] !== 0x18) return;
      const [, op, i, lo, hi, v, last] = b as unknown as number[],
        a = lo! | (hi! << 8);
      if (op === 3) stage.set(i!, v!);
      if (op === 5) reply = mem[a + i!]!;
      if (op === 9) {
        for (let n = 0; n <= last!; n++) {
          written.add(a + n);
          if (!opt.reject) mem[a + n] = stage.get(n)!;
        }
        stage.clear();
      }
    },
    receiveFeatureReport: async () => new DataView(new Uint8Array(opt.id === false ? [reply, 0, 0, 0, 0, 0, 0] : [7, reply, 0, 0, 0, 0, 0, 0]).buffer),
  };
  return { dev: dev as unknown as HIDDevice, mem, written };
}
const card = (dev: HIDDevice, brandId: string | null = null) =>
  ({ ...groupDevices([{ vendorId: dev.vendorId, productId: dev.productId, product: dev.productName, usagePage: 1, usage: 2, interface: 0 }])[0]!, ...(brandId ? { brandId } : {}) }) as Device;

test("SMX-R47: ışığı okur, yazar, başka bayta dokunmaz", async () => {
  const f = fake(0x1040, "SMX-R47 Gaming mouse", R47),
    before = [...f.mem],
    s = await rampage.open(card(f.dev), [f.dev]);
  expect(card(f.dev).brandId).toBe("rampage");
  const c = s!.client as ReturnType<typeof createR47>;
  await c.open!();
  const st = await c.readStatus();
  expect(st).toMatchObject({ name: "Rampage SMX-R47 X-JAMMER", lighting: { mode: "Sabit", color: "#0f00f0", speed: 0 } });
  expect(f.written.size).toBe(0);
  await c.setLighting!({ ...st.lighting!, color: "#ff8000" });
  expect([...f.mem.slice(0x20, 0x32)]).toEqual(Array(6).fill([0, 0x7f, 0xff]).flat());
  expect((await c.readStatus()).lighting).toMatchObject({ mode: "Sabit", color: "#ff8000" });
  for (const mode of R47_EFFECTS) {
    await c.setLighting!({ ...st.lighting!, color: "#ff8000", mode, speed: 3 });
    expect((await c.readStatus()).lighting!.mode).toBe(mode);
  }
  expect(Math.min(...f.written)).toBe(0x18);
  expect(Math.max(...f.written)).toBeLessThan(0x38);
  for (const a of [...Array(0x1c).keys(), 0x1d, 0x1e, 0x1f, 0x32, 0x34, 0x35, 0x38, 0x3e]) expect(f.mem[a]).toBe(before[a]);
}, 30000);
test("SMX-R47: kabul edilmeyen yazma geri alınır, kimlik alanına yazılamaz, yanlış mouse açılmaz", async () => {
  const f = fake(0x1040, "SMX-R47", R47, { reject: true }),
    before = [...f.mem],
    c = createR47(f.dev),
    l = (await c.readStatus()).lighting!;
  await expect(c.setLighting!({ ...l, mode: "Neon" })).rejects.toThrow("eski ayar");
  expect([...f.mem]).toEqual(before);
  await expect(new InstantMemory(f.dev).write([{ addr: 0, old: Array(8).fill(0), next: Array(8).fill(1) }])).rejects.toThrow("yazılmaz");
  const z = Array(8).fill(0);
  for (const bad of [
    { ...l, mode: "yok" },
    { ...l, speed: 9 },
    { ...l, color: "red" },
  ])
    expect(() => r47Encode(bad, { b18: z, b20: z, b28: z, b30: z })).toThrow();
  await expect(createR47(fake(0x1040, "SMX-R47", R47.replace("5a03a5", "000000")).dev).readStatus()).rejects.toThrow();
  const other = fake(0x1040, "Gaming mouse", R47);
  expect(await rampage.open(card(other.dev), [other.dev])).toBeNull();
  expect((await createR47(fake(0x1040, "SMX-R47", R47, { id: false }).dev).readStatus()).lighting!.mode).toBe("Sabit");
}, 30000);
test("Blink: DPI, tarama hızı ve tuşlar", async () => {
  const f = fake(0x1440, "INSTANT USB GAMING MOUSE", BLINK);
  expect(await rampage.open(card(f.dev), [f.dev])).toBeNull();
  const s = await rampage.open(card(f.dev, "rampage"), [f.dev]),
    c = s!.client as ReturnType<typeof createR47>;
  await c.open!();
  const st = await c.readStatus();
  expect(st).toMatchObject({ name: "Rampage Blink", pollingRateHz: 1000, buttons: { Left: "Left Click", Back: "Back Click" } });
  expect(st.dpiStages).toHaveLength(6);
  expect(f.written.size).toBe(0);
  await c.setPollingRate!(500);
  expect(f.mem[0x1e]).toBe(1);
  await c.setButton!("Back", "Middle Click");
  expect([...f.mem.slice(8, 16)]).toEqual([0x21, 0x22, 0x23, 0x22, 0x25, 0x20, 0x20, 0x20]);
  await c.setDpiStages!(st.dpiStages!.map((x, i) => ({ x: i ? x : 3200, y: i ? x : 3200 })));
  expect((await c.readStatus()).dpiStages![0]).toBe(3200);
  expect(Math.min(...f.written)).toBe(8);
  const macro = fake(0x1440, "x", BLINK.replace("2122232425", "2122232831")),
    m = (await rampage.open(card(macro.dev, "rampage"), [macro.dev]))!.client as typeof c;
  expect((await m.readStatus()).buttons).toBeUndefined();
}, 30000);
test("yeni markaların sayfaları ve VIA kimlikleri", () => {
  expect(
    [
      siteFor("womier", "keyboard", "Womier M68 HE V2"),
      siteFor("womier", "keyboard", "Womier SK75 TMR"),
      siteFor("womier", "keyboard", "Womier K87"),
      siteFor("iqunix", "keyboard", "IQUNIX EZ63"),
      siteFor("iqunix", "keyboard", "IQUNIX F97"),
      siteFor("lofree", "keyboard", "Lofree Flow Lite 84"),
      siteFor("xvx", "keyboard", "XVX M61"),
    ].map((s) => s?.key),
  ).toEqual(["womier-m68", "womier-he", "womier-indir", "iqunix-ez", undefined, "lofree", "xvx-indir"]);
  expect(SITES.every((s) => s.url.startsWith("https://"))).toBe(true);
  expect(new Set(SITES.map((s) => s.key)).size).toBe(SITES.length);
  const one = (vendorId: number, productId: number, product = "") => groupDevices([{ vendorId, productId, product, usagePage: 0xff60, usage: 0x61, interface: 1 }])[0]!;
  expect(one(0x4b42, 7)).toMatchObject({ brandId: "kbdfans", category: "keyboard" });
  expect(one(0xd60d, 0x3100).brandId).toBe("durgod");
  expect(brandHasDriver("skyloong") && brandHasDriver("microsoft") && brandHasDriver("rampage")).toBe(true);
});
