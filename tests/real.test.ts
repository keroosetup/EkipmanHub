import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { isImage, loadImage, loadProducts, WEEK } from "../electron/products";
import { mapMouse, pick, wrapMouse } from "../src/adapters/openmouse";
import { matchProduct, sameBrand, type Product } from "../src/core/products";
import type { KeyboardClient } from "../src/core/types";

const P = (title: string, vendor: string, type: string): Product => ({ title, vendor, type, image: `https://cdn.shopify.com/${title}.png`, handle: title });
const HE = " Klavye (Manyetik Switch / HE)";
const shop = [P("ATK RS7 V2 Alüminyum" + HE, "ATK", "Keyboard"), P("ATK RS63 Air" + HE, "ATK", "Keyboard"), P("ATK RS7 Air" + HE, "ATK", "Keyboard"), P("ATK 68RX" + HE, "ATK", "Keyboard"), P("ATK Dragonfly A9 Air Series Wireless Mouse", "ATK", "Mouse"),
  P("VXE R1 SE+ / R1 / R1 Pro / R1 Pro Max için Wraith Grip Tape V2", "Wraith Esports", "Grip Tape"), P("VXE Dragonfly R1 Wireless Mouse", "VXE", "Mouse"), P("VXE X3 Wireless Mouse", "VXE", "Mouse"),
  P("WLMouse Beast G Medium Wireless Mouse", "WLmouse", "Mouse"), P("WLMouse Beast G Max Wireless Mouse", "WLmouse", "Mouse"), P("WLMouse Beast X Max Magnezyum Wireless Mouse", "WLmouse", "Mouse"),
  P("FGG Madlions MAD68 HE V2" + HE, "FGG", "Keyboard"), P("FGG Madlions MAD60/68" + HE, "FGG", "Keyboard"), P("Wraith W65" + HE, "Wraith Esports", "Keyboard"), P("Wraith W60" + HE, "Wraith Esports", "Keyboard"), P("Wraith W1 Wireless Mouse", "Wraith Esports", "Mouse")];
test("takılı cihaz doğru ürünle eşleşir, emin değilse eşleşmez", () => {
  const m = (name: string, brand: string, category: "mouse" | "keyboard") => matchProduct(shop, { name, brand, category })?.title.replace(HE, "") ?? null;
  expect(m("ATK RS7 Air", "ATK", "keyboard")).toBe("ATK RS7 Air"); expect(m("ATK68 RX", "ATK", "keyboard")).toBe("ATK 68RX");
  expect(m("VXE R1 Pro Max", "VXE", "mouse")).toBe("VXE Dragonfly R1 Wireless Mouse"); expect(m("WLmouse Beast G Max", "WLMouse", "mouse")).toBe("WLMouse Beast G Max Wireless Mouse"); expect(m("WLmouse Beast G", "WLMouse", "mouse")).toMatch(/Beast G/);
  for (const n of ["MAD60 HE", "MAD60 HE RGB", "MAD60 HE Ultra", "MAD68 HE", "MAD68 HE RGB", "MAD68 HE Ultra"]) expect([n, m(`MADLIONS ${n}`, "FGG Madlions", "keyboard")]).toEqual([n, "FGG Madlions MAD60/68"]);
  for (const n of ["MAD68 HE V2", "MAD68 HE V2 RGB", "MAD68 HE V2 Ultra"]) expect(m(`MADLIONS ${n}`, "FGG Madlions", "keyboard")).toBe("FGG Madlions MAD68 HE V2");
  for (const n of ["MAD60 HE V2", "MAD68 Pro", "MAD68 Light", "MAD68 R"]) expect(m(`MADLIONS ${n}`, "FGG Madlions", "keyboard") ?? null).toBeNull(); expect(m("Wraith W65", "Wraith", "keyboard")).toBe("Wraith W65"); expect(m("Wraith W1", "Wraith", "mouse")).toBe("Wraith W1 Wireless Mouse");
  expect(m("VXE Mouse 1K Dongle", "VXE", "mouse")).toBeNull(); expect(m("ATK RS7 Turbo", "ATK", "keyboard")).toBeNull(); expect(m("Wraith W75", "Wraith", "keyboard")).toBeNull(); expect(m("ATK RS7 Air", "ATK", "mouse")).toBeNull();
  expect(shop.filter((p) => sameBrand(p, "FGG Madlions"))).toHaveLength(2);
});
test("ürün listesi: sayfalar, önbellek, internetsiz açılış", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "uph-")); let calls = 0;
  const page = (n: number) => ({ products: n === 1 ? [{ title: "A", vendor: "V", product_type: "Mouse", handle: "a", images: [{ src: "https://cdn.shopify.com/a.png" }] }, { title: "resimsiz", images: [] }, { title: "kötü", images: [{ src: "https://evil.test/a.png" }] }] : [] });
  const get = async (u: string) => { calls++; return new Response(JSON.stringify(page(Number(new URL(u).searchParams.get("page"))))); }, down = async () => { throw new Error("internet yok"); };
  expect(await loadProducts(await mkdtemp(path.join(tmpdir(), "uph-")), down, 1, 0)).toEqual([]);
  expect((await loadProducts(dir, get, 1000, 0)).map((p) => p.title)).toEqual(["A"]); expect(calls).toBe(2);
  await loadProducts(dir, get, 2000, 0); expect(calls).toBe(2); expect(await loadProducts(dir, down, 1000 + WEEK + 1, 0)).toHaveLength(1);
});
test("görsel: yalnızca izinli adres ve gerçek resim, ikinci kez indirilmez", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "uph-")); let n = 0; const png = Buffer.from("89504e470d0a1a0a", "hex");
  expect(isImage("http://cdn.shopify.com/a")).toBe(false); expect(isImage("https://cdn.shopify.com.evil.test/a")).toBe(false); expect(await loadImage(dir, "https://evil.test/a.png", 900, async () => new Response(png))).toBeNull();
  const get = async () => { n++; return new Response(png); };
  expect(await loadImage(dir, "https://cdn.shopify.com/a.png?v=1", 900, get)).toMatch(/^data:image\/png/); await loadImage(dir, "https://cdn.shopify.com/a.png?v=1", 900, get); expect(n).toBe(1);
  expect(await loadImage(dir, "https://cdn.shopify.com/b.png", 900, async () => new Response("<html>"))).toBeNull();
});

/** Gerçek bir MAD68 HE'den kaydedilmiş yanıtları oynatan sahte HID aygıtı. */
async function mad68() {
  const list = JSON.parse(await readFile("tests/mad68-he-reads.json", "utf8")) as { request: string; reply: string }[];
  let on: ((e: unknown) => void) | null = null;
  const dev = { vendorId: 0x373b, productId: 0x105c, productName: "MAD68", opened: false, collections: [{ usagePage: 0xff60, usage: 0x61, inputReports: [], outputReports: [], featureReports: [], children: [] }],
    open: async () => { dev.opened = true; }, close: async () => { dev.opened = false; }, addEventListener: (_: string, f: never) => { on = f; }, removeEventListener: () => { on = null; },
    sendReport: async (_: number, d: Uint8Array) => { const hex = Buffer.from(d).toString("hex"), r = list.find((x) => x.request === hex); if (r) queueMicrotask(() => on?.({ device: dev, reportId: 0, data: new DataView(new Uint8Array(Buffer.from(r.reply, "hex")).buffer) })); } };
  return dev as unknown as HIDDevice;
}
test("gerçek MAD68 HE yanıtları klavye ekranına doğru gelir", async () => {
  const s = pick([await mad68()])!; expect(s.kind).toBe("keyboard"); const c = s.client as KeyboardClient; await c.open!();
  const st = await c.readStatus(); expect(st.name).toBe("MADLIONS MAD68 HE"); expect(st.matrix).toHaveLength(5); expect(st.matrix!.flat().filter(Boolean)).toHaveLength(68); expect(st.matrix![0]![0]).toBe(0x29);
  expect(st.pollingRates).toEqual([1000, 2000, 4000, 8000]); expect(await c.readKey!(1, 1)).toEqual({ travel: 0.15, rt: { enabled: false, press: 0.05, release: 0.05 } });
}, 20000);
test("tanınmayan aygıta sürücü bağlanmaz", () => {
  expect(pick([{ vendorId: 0x1234, productId: 1, productName: "x", collections: [{ usagePage: 1, usage: 6, inputReports: [], outputReports: [], featureReports: [], children: [] }] } as unknown as HIDDevice])).toBeNull();
});
test("mouse köprüsü yalnızca değişeni yazar, kapalı ayarı göstermez", async () => {
  const log: string[] = []; const st = { brand: "VXE", name: "R1 Pro Max", ui: { dpiStageEditor: { maxStages: 6, minDpi: 50, maxDpi: 30000, stepDpi: 50 }, hideMotionSync: true }, batteryPercent: 80, batteryState: "Discharging", connectionType: "Wireless", dpi: 800, dpiStages: [400, 800], dpiStagesY: [400, 800], dpiStageColors: ["#ff0000", "#00ff00"], activeDpiStage: 1, pollingRateHz: 1000, supportedPollingRates: [500, 1000], motionSync: true, liftOffDistance: "Low", firmware: [] };
  const raw = { readStatus: async () => st, setMotionSync: async () => {}, setPollingRate: async (v: number) => log.push(`hz ${v}`), setDpi: async () => {}, setDpiStageValue: async (i: number, ...v: number[]) => log.push(`${i}:${v}`), setDpiStageCount: async (n: number) => log.push(`n${n}`), setDpiStageColor: async (i: number, c: string) => log.push(`${i}${c}`) };
  const c = wrapMouse(raw), s = await c.readStatus(); expect(s).toMatchObject({ name: "VXE R1 Pro Max", motionSync: null, connection: "Wireless", batteryPercent: 80, dpiLimits: { max: 30000 } });
  await c.setDpiStages!([{ x: 400, y: 400, color: "#FF0000" }, { x: 1600, y: 1600, color: "#0000ff" }]); expect(log).toEqual(["1:1600", "1#0000ff"]); expect(c.setDebounce).toBeUndefined();
  expect(mapMouse({ ...st, ui: { settingsReady: false } } as never, raw as never)).toMatchObject({ pollingRates: [], lod: null, lighting: null }); expect(s.dongleLight).toBeNull();
});
import { audioDevices, groupDevices, JACK_ID } from "../src/core/enumeration";
import { mainDevices } from "../src/core/store";
import { shortTitle } from "../src/core/products";
import { contentBox } from "../src/core/contentBox";
test("ana sayfada yalnızca tanınan klavye, mouse ve kulaklık", () => {
  const d = [...groupDevices([{ vendorId: 0x373b, productId: 1, product: "ATK RS7 Air Klavye" }, { vendorId: 9, productId: 9, product: "LED Controller" }, { vendorId: 8, productId: 8, product: "USB Keyboard" }, { vendorId: 7, productId: 7, product: "Xbox Controller" }, { vendorId: 0x093a, productId: 0x522c, product: "2.4G Mouse" }]),
    ...audioDevices([{ kind: "audiooutput", label: "Hoparlör (Realtek(R) Audio)", deviceId: "a" }, { kind: "audiooutput", label: "LG Monitör (NVIDIA High Definition Audio)", deviceId: "b" }, { kind: "audiooutput", label: "Kulaklık (HyperX Cloud) (0951:16a4)", deviceId: "c" }])];
  const s = { sessions: {}, showUnknown: false, picks: {}, custom: [] };
  expect(mainDevices(d, s).map((x) => x.name).sort()).toEqual(["3,5 mm kulaklık", "ATK RS7 Air Klavye", "HyperX Cloud", "Wraith W1"]); expect(mainDevices(d, { ...s, showUnknown: true }).map((x) => x.name)).toContain("USB Keyboard");
  expect(audioDevices([{ kind: "audiooutput", label: "LG (NVIDIA High Definition Audio)", deviceId: "b" }])).toEqual([]); expect(d.some((x) => x.id === JACK_ID)).toBe(true);
});
test("kulaklık fotoğrafı ve kırpma", () => {
  const list = [P("Moondrop Dawn Pro DAC/AMP Ses Kartı", "Moondrop", "DAC/AMP"), P("Moondrop Blessing 3 IEM Kulaklık", "Moondrop", "Headphone"), P("AFUL Miracle One IEM Kulaklık", "AFUL", "Headphone")];
  expect(matchProduct(list, { name: "Moondrop Dawn Pro", brand: "Moondrop", category: "audio" })).toBeNull(); expect(matchProduct(list, { name: "Moondrop Blessing 3", brand: "Moondrop", category: "audio" })?.type).toBe("Headphone"); expect(shortTitle(list[2]!)).toBe("AFUL Miracle One"); expect(shortTitle(shop[2]!)).toBe("ATK RS7 Air");
  const px = new Uint8ClampedArray(10 * 10 * 4); px.set([9, 9, 9, 255], (3 * 10 + 4) * 4); px.set([9, 9, 9, 255], (6 * 10 + 7) * 4); expect(contentBox(px, 10, 10)).toEqual({ x: 4, y: 3, w: 4, h: 4 }); expect(contentBox(new Uint8ClampedArray(16), 2, 2)).toBeNull();
});
