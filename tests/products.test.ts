import { loadImage } from "../electron/products/images";
import { isImage } from "../electron/products/images-from";
import { loadAll, loadShop, SOURCES } from "../electron/products/shop-list";
import { mapMouse, wrapMouse } from "../src/drivers/mouse";
import { pickSession } from "../src/drivers/openmouse";
import { contentBox } from "../src/photo/content-box";
import { audioDevices, JACK_ID } from "../src/shared/audio-devices";
import { groupDevices } from "../src/shared/enumerate";
import { matchProduct, sameBrand, type Product, shortTitle } from "../src/shared/products";
import { type KeyboardClient } from "../src/shared/types";
import { mainDevices } from "../src/state/devices";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Library } from "../src/drivers/library";
import { expect, test } from "vitest";

const P = (title: string, vendor: string, type: string): Product => ({ title, vendor, type, image: `https://cdn.shopify.com/${title}.png`, handle: title });
const HE = " Klavye (Manyetik Switch / HE)";
const shop = [
  P("ATK RS7 V2 Alüminyum" + HE, "ATK", "Keyboard"),
  P("ATK RS63 Air" + HE, "ATK", "Keyboard"),
  P("ATK RS7 Air" + HE, "ATK", "Keyboard"),
  P("ATK 68RX" + HE, "ATK", "Keyboard"),
  P("ATK Dragonfly A9 Air Series Wireless Mouse", "ATK", "Mouse"),
  P("VXE R1 SE+ / R1 / R1 Pro / R1 Pro Max için Wraith Grip Tape V2", "Wraith Esports", "Grip Tape"),
  P("VXE Dragonfly R1 Wireless Mouse", "VXE", "Mouse"),
  P("VXE X3 Wireless Mouse", "VXE", "Mouse"),
  P("WLMouse Beast G Medium Wireless Mouse", "WLmouse", "Mouse"),
  P("WLMouse Beast G Max Wireless Mouse", "WLmouse", "Mouse"),
  P("WLMouse Beast X Max Magnezyum Wireless Mouse", "WLmouse", "Mouse"),
  P("FGG Madlions MAD68 HE V2" + HE, "FGG", "Keyboard"),
  P("FGG Madlions MAD60/68" + HE, "FGG", "Keyboard"),
  P("Wraith W65" + HE, "Wraith Esports", "Keyboard"),
  P("Wraith W60" + HE, "Wraith Esports", "Keyboard"),
  P("Wraith W1 Wireless Mouse", "Wraith Esports", "Mouse"),
];
test("takılı cihaz doğru ürünle eşleşir, emin değilse eşleşmez", () => {
  const m = (name: string, brand: string, category: "mouse" | "keyboard") => matchProduct(shop, { name, brand, category })?.title.replace(HE, "") ?? null;
  expect(m("ATK RS7 Air", "ATK", "keyboard")).toBe("ATK RS7 Air");
  expect(m("ATK68 RX", "ATK", "keyboard")).toBe("ATK 68RX");
  expect(m("VXE R1 Pro Max", "VXE", "mouse")).toBe("VXE Dragonfly R1 Wireless Mouse");
  expect(m("WLmouse Beast G Max", "WLMouse", "mouse")).toBe("WLMouse Beast G Max Wireless Mouse");
  expect(m("WLmouse Beast G", "WLMouse", "mouse")).toMatch(/Beast G/);
  for (const n of ["MAD60 HE", "MAD60 HE RGB", "MAD60 HE Ultra", "MAD68 HE", "MAD68 HE RGB", "MAD68 HE Ultra"])
    expect([n, m(`MADLIONS ${n}`, "FGG Madlions", "keyboard")]).toEqual([n, "FGG Madlions MAD60/68"]);
  for (const n of ["MAD68 HE V2", "MAD68 HE V2 RGB", "MAD68 HE V2 Ultra"]) expect(m(`MADLIONS ${n}`, "FGG Madlions", "keyboard")).toBe("FGG Madlions MAD68 HE V2");
  for (const n of ["MAD60 HE V2", "MAD68 Pro", "MAD68 Light", "MAD68 R"]) expect(m(`MADLIONS ${n}`, "FGG Madlions", "keyboard") ?? null).toBeNull();
  expect(m("Wraith W65", "Wraith", "keyboard")).toBe("Wraith W65");
  expect(m("Wraith W1", "Wraith", "mouse")).toBe("Wraith W1 Wireless Mouse");
  expect(m("VXE Mouse 1K Dongle", "VXE", "mouse")).toBeNull();
  expect(m("ATK RS7 Turbo", "ATK", "keyboard")).toBeNull();
  expect(m("Wraith W75", "Wraith", "keyboard")).toBeNull();
  expect(m("ATK RS7 Air", "ATK", "mouse")).toBeNull();
  expect(shop.filter((p) => sameBrand(p, "FGG Madlions"))).toHaveLength(2);
});
const [SHOP] = SOURCES as [(typeof SOURCES)[number]];
const WEEK = 7 * 86_400_000;
test("ürün listesi: sayfalar, önbellek, internetsiz açılış", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "uph-"));
  let calls = 0;
  const page = (n: number) => ({
    products:
      n === 1
        ? [
            { title: "A", vendor: "V", product_type: "Mouse", handle: "a", images: [{ src: "https://cdn.shopify.com/a.png" }] },
            { title: "resimsiz", images: [] },
            { title: "kötü", images: [{ src: "https://evil.test/a.png" }] },
          ]
        : [],
  });
  const get = async (u: string) => {
      calls++;
      return new Response(JSON.stringify(page(Number(new URL(u).searchParams.get("page")))));
    },
    down = async () => {
      throw new Error("internet yok");
    };
  expect(await loadShop(await mkdtemp(path.join(tmpdir(), "uph-")), down, SHOP, { now: 1, wait: 0 })).toEqual({ list: [], missed: true });
  expect((await loadShop(dir, get, SHOP, { now: 1000, wait: 0 })).list.map((p) => p.title)).toEqual(["A"]);
  expect(calls).toBe(2);
  await loadShop(dir, get, SHOP, { now: 2000, wait: 0 });
  expect(calls).toBe(2);
  expect(await loadShop(dir, down, SHOP, { now: 1000 + WEEK + 1, wait: 0 })).toMatchObject({ list: [{ title: "A" }], missed: true });
});
test("internet sonradan gelirse yalnızca eksik mağazalar yeniden denenir", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "uph-"));
  const asked: string[] = [];
  let open: (host: string) => boolean = () => false;
  const get = async (u: string): Promise<Response> => {
    const { hostname, searchParams } = new URL(u);
    asked.push(hostname);
    if (!open(hostname)) throw new Error("internet yok");
    if (hostname === "incatech.net") return new Response(`<span data-light-src="/assets/images/products/a.png" aria-label="IMG-349 Gaming Mouse">`);
    const products = searchParams.get("page") === "1" ? [{ title: `Wraith W1 ${hostname}`, vendor: "Wraith Esports", product_type: "Mouse", handle: "a", images: [{ src: "https://cdn.shopify.com/a.png" }] }] : [];
    return new Response(JSON.stringify({ products }));
  };
  const load = (): ReturnType<typeof loadAll> => loadAll(dir, get, undefined, { wait: 0, every: 0 });
  // Hiç internet yok: elle yazılmış modeller yine gelir, ama liste eksik sayılır.
  const none = await load();
  expect(none.missed).toBe(true);
  expect(none.list.length).toBeGreaterThan(0);
  expect(new Set(asked).size).toBe(new Set(SOURCES.map((s) => new URL(s.url).hostname)).size);
  // Biri dışında hepsi açık.
  const closed = new URL(SOURCES[0]!.url).hostname;
  open = (host) => host !== closed;
  expect((await load()).missed).toBe(true);
  asked.length = 0;
  open = () => true;
  const all = await load();
  expect(all.missed).toBe(false);
  expect(new Set(asked)).toEqual(new Set([closed]));
  expect(all.list.some((p) => p.title.includes(closed))).toBe(true);
});
test("görsel: yalnızca izinli adres ve gerçek resim, ikinci kez indirilmez", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "uph-"));
  let n = 0;
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  expect(isImage("http://cdn.shopify.com/a")).toBe(false);
  expect(isImage("https://cdn.shopify.com.evil.test/a")).toBe(false);
  expect(await loadImage(dir, "https://evil.test/a.png", 900, async () => new Response(png))).toBeNull();
  const get = async () => {
    n++;
    return new Response(png);
  };
  expect(await loadImage(dir, "https://cdn.shopify.com/a.png?v=1", 900, get)).toMatch(/^data:image\/png/);
  await loadImage(dir, "https://cdn.shopify.com/a.png?v=1", 900, get);
  expect(n).toBe(1);
  expect(await loadImage(dir, "https://cdn.shopify.com/b.png", 900, async () => new Response("<html>"))).toBeNull();
});

/** Gerçek bir MAD68 HE'den kaydedilmiş yanıtları oynatan sahte HID aygıtı. */
async function mad68() {
  const list = JSON.parse(await readFile("tests/mad68-he-reads.json", "utf8")) as { request: string; reply: string }[];
  let on: ((e: unknown) => void) | null = null;
  const dev = {
    vendorId: 0x373b,
    productId: 0x105c,
    productName: "MAD68",
    opened: false,
    collections: [{ usagePage: 0xff60, usage: 0x61, inputReports: [], outputReports: [], featureReports: [], children: [] }],
    open: async () => {
      dev.opened = true;
    },
    close: async () => {
      dev.opened = false;
    },
    addEventListener: (_: string, f: never) => {
      on = f;
    },
    removeEventListener: () => {
      on = null;
    },
    sendReport: async (_: number, d: Uint8Array) => {
      const hex = Buffer.from(d).toString("hex"),
        r = list.find((x) => x.request === hex);
      if (r) queueMicrotask(() => on?.({ device: dev, reportId: 0, data: new DataView(new Uint8Array(Buffer.from(r.reply, "hex")).buffer) }));
    },
  };
  return dev as unknown as HIDDevice;
}
test("gerçek MAD68 HE yanıtları klavye ekranına doğru gelir", async () => {
  const s = pickSession([await mad68()])!;
  expect(s.kind).toBe("keyboard");
  const c = s.client as KeyboardClient;
  await c.open!();
  const st = await c.readStatus();
  expect(st.name).toBe("MADLIONS MAD68 HE");
  expect(st.matrix).toHaveLength(5);
  expect(st.matrix!.flat().filter(Boolean)).toHaveLength(68);
  expect(st.matrix![0]![0]).toBe(0x29);
  expect(st.pollingRates).toEqual([1000, 2000, 4000, 8000]);
  expect(await c.readKey!(1, 1)).toEqual({ travel: 0.15, rt: { enabled: false, press: 0.05, release: 0.05 } });
}, 20000);
test("tanınmayan aygıta sürücü bağlanmaz", () => {
  expect(
    pickSession([
      { vendorId: 0x1234, productId: 1, productName: "x", collections: [{ usagePage: 1, usage: 6, inputReports: [], outputReports: [], featureReports: [], children: [] }] } as unknown as HIDDevice,
    ]),
  ).toBeNull();
});
test("mouse köprüsü yalnızca değişeni yazar, kapalı ayarı göstermez", async () => {
  const log: string[] = [];
  const st = {
    brand: "VXE",
    name: "R1 Pro Max",
    ui: { dpiStageEditor: { maxStages: 6, minDpi: 50, maxDpi: 30000, stepDpi: 50 }, hideMotionSync: true },
    batteryPercent: 80,
    batteryState: "Discharging",
    connectionType: "Wireless",
    dpi: 800,
    dpiStages: [400, 800],
    dpiStagesY: [400, 800],
    dpiStageColors: ["#ff0000", "#00ff00"],
    activeDpiStage: 1,
    pollingRateHz: 1000,
    supportedPollingRates: [500, 1000],
    motionSync: true,
    liftOffDistance: "Low",
    firmware: [],
  };
  const raw = {
    readStatus: async () => st,
    setMotionSync: async () => {},
    setPollingRate: async (v: number) => log.push(`hz ${v}`),
    setDpi: async () => {},
    setDpiStageValue: async (i: number, ...v: number[]) => log.push(`${i}:${v}`),
    setDpiStageCount: async (n: number) => log.push(`n${n}`),
    setDpiStageColor: async (i: number, c: string) => log.push(`${i}${c}`),
  };
  const c = wrapMouse(raw),
    s = await c.readStatus();
  expect(s).toMatchObject({ name: "VXE R1 Pro Max", motionSync: null, connection: "Wireless", batteryPercent: 80, dpiLimits: { max: 30000 } });
  await c.setDpiStages!([
    { x: 400, y: 400, color: "#FF0000" },
    { x: 1600, y: 1600, color: "#0000ff" },
  ]);
  expect(log).toEqual(["1:1600", "1#0000ff"]);
  expect(c.setDebounce).toBeUndefined();
  expect(mapMouse({ ...st, ui: { settingsReady: false } } as never, new Library(raw))).toMatchObject({ pollingRates: [], lod: null, lighting: null });
  expect(s.dongleLight).toBeNull();
});

test("ana sayfada yalnızca tanınan klavye, mouse ve kulaklık", () => {
  const d = [
    ...groupDevices([
      { vendorId: 0x373b, productId: 1, product: "ATK RS7 Air Klavye" },
      { vendorId: 9, productId: 9, product: "LED Controller" },
      { vendorId: 8, productId: 8, product: "USB Keyboard" },
      { vendorId: 7, productId: 7, product: "Xbox Controller" },
      { vendorId: 0x093a, productId: 0x522c, product: "2.4G Mouse" },
    ]),
    ...audioDevices([
      { kind: "audiooutput", label: "Hoparlör (Realtek(R) Audio)", deviceId: "a" },
      { kind: "audiooutput", label: "LG Monitör (NVIDIA High Definition Audio)", deviceId: "b" },
      { kind: "audiooutput", label: "Kulaklık (HyperX Cloud) (0951:16a4)", deviceId: "c" },
    ]),
  ];
  const s = { sessions: {}, showUnknown: false, picks: {}, custom: [] };
  expect(
    mainDevices(d, s)
      .map((x) => x.name)
      .sort(),
  ).toEqual(["3,5 mm kulaklık", "ATK RS7 Air Klavye", "HyperX Cloud", "Wraith W1"]);
  expect(mainDevices(d, { ...s, showUnknown: true }).map((x) => x.name)).toContain("USB Keyboard");
  expect(audioDevices([{ kind: "audiooutput", label: "LG (NVIDIA High Definition Audio)", deviceId: "b" }])).toEqual([]);
  expect(d.some((x) => x.id === JACK_ID)).toBe(true);
});
test("kulaklık fotoğrafı ve kırpma", () => {
  const list = [
    P("Moondrop Dawn Pro DAC/AMP Ses Kartı", "Moondrop", "DAC/AMP"),
    P("Moondrop Blessing 3 IEM Kulaklık", "Moondrop", "Headphone"),
    P("AFUL Miracle One IEM Kulaklık", "AFUL", "Headphone"),
  ];
  expect(matchProduct(list, { name: "Moondrop Dawn Pro", brand: "Moondrop", category: "audio" })).toBeNull();
  expect(matchProduct(list, { name: "Moondrop Blessing 3", brand: "Moondrop", category: "audio" })?.type).toBe("Headphone");
  expect(shortTitle(list[2]!)).toBe("AFUL Miracle One");
  expect(shortTitle(shop[2]!)).toBe("ATK RS7 Air");
  const px = new Uint8ClampedArray(10 * 10 * 4);
  px.set([9, 9, 9, 255], (3 * 10 + 4) * 4);
  px.set([9, 9, 9, 255], (6 * 10 + 7) * 4);
  expect(contentBox(px, 10, 10)).toEqual({ x: 4, y: 3, w: 4, h: 4 });
  expect(contentBox(new Uint8ClampedArray(16), 2, 2)).toBeNull();
});
