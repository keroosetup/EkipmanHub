import { isImage } from "../electron/products/images-from";
import { parseApps, parseFront } from "../electron/sound/helper";
import { pickSession } from "../src/drivers/openmouse";
import { audioDevices, micDevices } from "../src/shared/audio-devices";
import { basicLine, parseBasic, BASIC_DEFAULT, BASIC_KEYS } from "../src/shared/basic";
import { batteries, LowBattery } from "../src/shared/battery";
import { BRANDS } from "../src/shared/brands";
import { groupDevices } from "../src/shared/enumerate";
import { matchProduct, type Product, sameBrand, isGear } from "../src/shared/products";
import { cleanShop, kindOf, modelOf, SHOPS, unique } from "../src/shared/shops";
import { siteFor, SITES, onSite, zoomFor } from "../src/shared/sites";
import { type Device } from "../src/shared/types";
import { AutoSwitch, matchApp } from "../src/sound/auto";
import { deviceSite, mainDevices, pickFits, allDevices } from "../src/state/devices";
import { readFileSync } from "node:fs";
import SHOP_DATA from "../src/shared/data/shops.json";
import { expect, test } from "vitest";

(globalThis as { window?: unknown }).window ??= globalThis;
type Row = [number, number, string, "k" | "m", [number, number | null][]];
const rows = JSON.parse(readFileSync(new URL("./cihazlar.json", import.meta.url), "utf8")) as Row[];
const rep = (reportId: number, reportCount = 64) => ({ reportId, items: [{ reportSize: 8, reportCount }] });
/** Bilinen her USB kimliği takılmış gibi: tür, marka ve ayar ekranı bulunmalı, hiçbiri programı düşürmemeli. */
test("bilinen bütün cihazlar sanal olarak takılır", () => {
  let ready = 0,
    wrong = 0,
    noBrand = 0;
  for (const [vendorId, productId, product, kind, own] of rows) {
    const pages: [number, number | null][] = [
      ...(own.length ? own : ([[0xff00, 1], [0xffff, 0], ...(kind === "k" ? [[0xff60, 0x61]] : [])] as [number, number][])),
      [1, 2],
      [1, 6],
      [1, 0x80],
      [0xff01, 1],
      [0xff01, 2],
      [0xff02, 2],
      [0xff05, 1],
      [0xffa0, 1],
      [12, 1],
      [0xff13, 1],
    ];
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => rep(i)),
      cols = pages.map(([usagePage, usage]) => ({ usagePage, usage: usage ?? 1, inputReports: all, outputReports: all, featureReports: [rep(0, 90), ...all.slice(1)], children: [] }));
    const d = groupDevices([
      { vendorId, productId, product, usagePage: 1, usage: kind === "k" ? 6 : 2, interface: 0 },
      ...cols.map((c, i) => ({ vendorId, productId, product, usagePage: c.usagePage, usage: c.usage, interface: i + 1 })),
    ])[0]!;
    const hid = (collections: unknown[]) =>
      ({
        vendorId,
        productId,
        productName: product,
        opened: false,
        collections,
        open: async () => {},
        close: async () => {},
        addEventListener() {},
        removeEventListener() {},
        sendReport: async () => {},
        sendFeatureReport: async () => {},
        receiveFeatureReport: async () => new DataView(new ArrayBuffer(64)),
      }) as unknown as HIDDevice;
    const s = pickSession([...cols.map((c) => hid([c])), hid(cols)], d.category);
    if (s || siteFor(d.brandId, d.category, d.name)) ready++;
    if (s && s.kind !== d.category) wrong++;
    if (!d.brandId) noBrand++;
  }
  console.log(`${rows.length} cihaz: ${ready} ayar ekranına gidiyor, ${noBrand} markasını bildirmiyor, ${wrong} türü belirsiz`);
  expect(ready / rows.length).toBeGreaterThan(0.95);
  expect(wrong).toBeLessThan(5);
  expect(noBrand).toBeLessThan(90);
}, 60000);
test("adını söylemeyen alıcı kimliğinden tanınır, adını söyleyene dokunulmaz", () => {
  const one = (vendorId: number, productId: number, product: string) => groupDevices([{ vendorId, productId, product, usagePage: 1, usage: 2, interface: 0 }])[0]!;
  expect(one(0x1915, 0x0815, "2.4G Receiver")).toMatchObject({ brandId: "darmoshark", category: "mouse", name: "Darmoshark M5 V2S" });
  expect(one(0x1915, 0x0815, "Hawk HK258").brandId).toBe("hawk");
  expect(one(0x093a, 0x522c, "").name).toBe("Wraith W1");
});
test("programa göre ses modu: kısa geçişte değişmez, kullanıcının kuralı öndedir", () => {
  const a = new AutoSwitch(),
    r = [{ app: "Oyunum.exe", name: "Oyunum", mode: "film" as const }];
  expect(a.feed("VALORANT-Win64-Shipping", 0, r)).toBeUndefined();
  expect(a.feed("VALORANT-Win64-Shipping", 2100, r)).toMatchObject({ mode: "game", name: "VALORANT" });
  expect(a.feed("explorer", 3000, r)).toBeUndefined();
  expect(a.feed("VALORANT-Win64-Shipping", 5000, r)).toBeUndefined();
  expect(a.feed("EkipmanHub", 9000, r)).toBeUndefined();
  expect(a.feed("discord", 10000, r)).toBeUndefined();
  expect(a.feed("discord", 21000, r)).toBeUndefined();
  expect(a.feed("discord", 22100, r)).toBeNull();
  expect(a.feed("oyunum", 23000, r)).toBeUndefined();
  expect(a.feed("oyunum", 25100, r)).toMatchObject({ mode: "film" });
  expect(matchApp("spotify", [])?.mode).toBe("music");
  expect(matchApp("constructor", [])).toBeNull();
  expect(matchApp("cs2", [{ app: "cs2", name: "CS2", mode: "off" }])?.mode).toBe("off");
  const b = (s: string) => Buffer.from(s).toString("base64");
  expect(parseFront(`ok;${b("cs2")}`)).toBe("cs2");
  expect(parseFront("none")).toBeNull();
  expect(parseApps(`ok|${b("cs2")};${b("Counter-Strike 2")}`)).toEqual([{ app: "cs2", title: "Counter-Strike 2" }]);
  expect(parseApps("err")).toEqual([]);
});
test("pil: demo sayılmaz, her boşalmada bir kez haber verir", () => {
  const d = { id: "a", demo: false } as Device,
    l = (p: number, charging = false) => batteries([d, { id: "b", demo: true } as Device], { a: { status: { batteryPercent: p, charging } }, b: { status: { batteryPercent: 5 } } }, () => "X"),
    w = new LowBattery();
  expect([l(50), l(20), l(15), l(18), l(10, true), l(12)].map((x) => w.feed(x).length)).toEqual([0, 1, 0, 0, 0, 1]);
});
test("mağaza ürünleri: tür, sade ad, aksesuar elenir, tekrar edilmez", () => {
  const shop = (b?: string) => SHOPS.find((s) => s.brand === b)!,
    p = (title: string, type = "", vendor = ""): Product => ({ title, type, vendor, image: "x", handle: title });
  const names = (s: ReturnType<typeof shop>, ...l: Product[]) => cleanShop(l, s).map((x) => `${x.vendor}/${x.type}/${x.title}`);
  expect(
    names(
      shop("Attack Shark"),
      p("ATTACK SHARK X82 HE 75% Rapid Trigger Gaming Keyboard", "He Keyboard"),
      p("ATTACK SHARK R5 TURBO Carbon Fiber Wireless Mouse", "Mouse"),
      p("AJAZZ AK820 PRO Keyboard", "Gaming Keyboard"),
      p("ATTACK SHARK Coiled Cable", "Coiled Cable"),
      p("X11 Mouse Grip Tape", "Mouse"),
    ),
  ).toEqual(["Attack Shark/Keyboard/Attack Shark X82 HE", "Attack Shark/Mouse/Attack Shark R5 TURBO", "AJAZZ/Keyboard/AJAZZ AK820 PRO"]);
  expect(names(shop("ATK"), p("VXE MAD R Wireless Mouse", "Wireless Mice"))).toEqual(["VXE/Mouse/VXE MAD R"]);
  expect(
    names(
      shop(undefined),
      p("Razer DeathAdder V3 Pro Ergonomic Wireless Gaming Mouse", "Gaming Mice", "Razer"),
      p("Logitech G305 Lightspeed Wireless Gaming Mouse - White", "Gaming Mice", "Logitech"),
      p("Tenda Router", "Wireless Routers", "Tenda"),
      p("AULA F75 Wireless Mechanical Keyboard", "", "mechkeysshop"),
    ),
  ).toEqual(["Razer/Mouse/Razer DeathAdder V3 Pro", "Logitech G/Mouse/Logitech G G305 Lightspeed", "AULA/Keyboard/AULA F75"]);
  expect(kindOf("SLX Titan", "", "Mouse")).toBe("Mouse");
  expect(kindOf("Dongle - SLX", "", "Mouse")).toBeNull();
  expect(kindOf("EC75", "Electronics > Electronics Accessories > Keyboards")).toBe("Keyboard");
  expect(modelOf("🎁 HTS Plus Ultra 8K Wireless Mouse", /g-wolves/i)).toBe("HTS Plus Ultra");
  const list = cleanShop([p("Razer Viper V3 Pro Wireless - Black", "Gaming Mice", "Razer"), p("Razer Viper V3 Pro - White Mouse", "Gaming Mice", "Razer")], shop(undefined));
  expect(unique(list)).toHaveLength(1);
  expect(matchProduct(list, { name: "Razer Viper V3 Pro", brand: "Razer", category: "mouse" })?.title).toBe("Razer Viper V3 Pro");
  expect(SHOPS.every((s) => !s.brand || BRANDS.some((b) => b.name === s.brand))).toBe(true);
  expect(new Set(SHOPS.map((s) => s.file)).size).toBe(SHOPS.length);
});
test("Ulugames ve Smailwolf: ayar sayfası, tanıma ve mağaza ürünleri", async () => {
  for (const [b, c] of [
    ["ulugames", "mouse"],
    ["ulugames", "keyboard"],
    ["smailwolf", "mouse"],
  ] as const)
    expect(siteFor(b, c, "x")?.url).toBe("https://driver.ulugames.com.tr/");
  const id = (product: string) => groupDevices([{ vendorId: 0x9999, productId: 1, product, usagePage: 1, usage: 2, interface: 0 }])[0]!.brandId;
  expect([id("Ulugames Reload Pro"), id("Smailwolf RS6"), id("Reload Pro 8K")]).toEqual(["ulugames", "smailwolf", "ulugames"]);
  const p = (title: string, vendor: string, type: string) => ({ title, vendor, type, image: "https://cdn.shopify.com/x.png", handle: "x" }),
    shop = SHOPS.find((s) => s.url.includes("ulugames"))!;
  expect(
    cleanShop(
      [
        p("Smailwolf G900 Kablosuz Oyuncu Kulaklığı", "Smailwolf", "Kulaklık"),
        p("Smailwolf M8 Wireless Mouse", "Smailwolf", "Mouse"),
        p("Ulugames Howl 75 Manyetik Switch Klavye", "UluGames", "Klavye"),
        p("Ulugames Pixel Arcade Keycap", "UluGames", "Keycap"),
        p("UluGames Cam MousePad", "UluGames", "mousepad"),
        p("UluGames Universal Dot Skates", "UluGames", "Skates"),
        p("Ko-Star Mikrofon", "Ko-Star", "Mikrofon"),
      ] as never,
      shop,
    ).map((x) => [x.title, x.type]),
  ).toEqual([
    ["Smailwolf G900", "Headset"],
    ["Smailwolf M8", "Mouse"],
    ["Ulugames Howl 75", "Keyboard"],
  ]);
});
test("Wraith klavyeleri: aynı numarayı paylaşan W60 başka model sanılmaz", async () => {
  const d = (product: string) => groupDevices([{ vendorId: 0x2e3c, productId: 0xc365, product, usagePage: 1, usage: 2, interface: 0 }])[0]!;
  expect(["USB Device", "Wraith W60", "W60 HE", "W-65", "W100", "Wraith W75", ""].map((x) => d(x).name)).toEqual([
    "Wraith klavye",
    "Wraith W60",
    "Wraith W60",
    "Wraith W65",
    "Wraith W100",
    "Wraith W75",
    "Wraith klavye",
  ]);
  for (const x of ["USB Device", "W60 HE", ""]) {
    expect(d(x)).toMatchObject({ category: "keyboard", brandId: "wraith" });
    expect(deviceSite(d(x), undefined)?.key).toBe("wraith-klavye");
  }
  const shop = ["W60", "W65", "W75"].map((m) => ({ title: `Wraith ${m} Klavye`, vendor: "Wraith Esports", type: "Keyboard", image: "x", handle: m }));
  const m = (n: string) => matchProduct(shop, { name: n, brand: "Wraith", category: "keyboard" })?.handle;
  expect([m("Wraith klavye"), m("Wraith W60")]).toEqual([undefined, "W60"]);
});
test("Blueforce: tanıma, model fotoğrafı ve Blue markasıyla karışmama", async () => {
  const id = (product: string) => groupDevices([{ vendorId: 0x9999, productId: 1, product, usagePage: 1, usage: 6, interface: 0 }])[0]!.brandId;
  expect([id("Blueforce Runner"), id("BLUE FORCE Gaming Keyboard"), id("ST-MK76C")]).toEqual(["blueforce", "blueforce", "blueforce"]);
  const m = (name: string, category: "keyboard" | "mouse" = "keyboard") => matchProduct(SHOP_DATA.fixed, { name, brand: "Blueforce", category })?.title;
  expect([m("Blueforce Runner"), m("Blueforce Majesty 62"), m("Blueforce Luxor", "mouse"), m("Blueforce klavye")]).toEqual(["Blueforce Runner", "Blueforce Majesty 62", "Blueforce Luxor", undefined]);
  expect(SHOP_DATA.fixed.every((p) => isImage(p.image) && sameBrand(p, "Blueforce") && !sameBrand(p, "Blue"))).toBe(true);
  expect(isImage("https://storage.googleapis.com/baska/x.jpg")).toBe(false);
  expect(new Set(SHOP_DATA.fixed.map((p) => p.handle)).size).toBe(6);
});
test("yeni ayar sayfaları doğru modele açılır", async () => {
  const u = (b: string, c: "mouse" | "keyboard", m = "") => siteFor(b, c, m)?.url.replace("https://", "").replace(/\/$/, "");
  const cases: [string, "mouse" | "keyboard", string, string][] = [
    ["ducky", "keyboard", "Ducky One X", "one-x.duckyhub.io/stroke"],
    ["ducky", "keyboard", "Ducky OK-HE", "duckyhub.io"],
    ["varmilo", "keyboard", "Varmilo Minilo75 HE", "varmilohe.cn"],
    ["varmilo", "keyboard", "Varmilo FK2", "fk2.varmilo.com"],
    ["varmilo", "keyboard", "Varmilo APV87", "varmilo.kbhub.org"],
    ["varmilo", "keyboard", "Varmilo VA87M", "varmilo.com/pages/manual"],
    ["waizowl", "mouse", "Waizowl OGM Pro V2", "owlnest.waizowl.com"],
    ["waizowl", "mouse", "Cloud Ultra", "uwb.waizowl.com"],
    ["keydous", "keyboard", "Keydous NJ98", "keydousnj.rongyuan.tech"],
    ["keydous", "keyboard", "NJ98-CP V4S TMR", "www.qmk.top"],
    ["chilkey", "keyboard", "Chilkey ND75 LP", "nd75lp.chilkey.com"],
    ["chilkey", "keyboard", "Chilkey ND75", "nd75.chilkey.com"],
    ["chilkey", "keyboard", "Chilkey ND65", "chilkey.com/pages/console"],
    ["chilkey", "mouse", "Glacier", "glacierlw.chilkey.com"],
    ["weikav", "keyboard", "Weikav NUT65 CU", "weikavnut65cu.hsgaming.cn"],
    ["weikav", "keyboard", "Weikav NUT65", "weikavnut65.hsgaming.cn"],
    ["weikav", "keyboard", "Weikav NUT75", "weikav.driveall.cn"],
    ["weikav", "keyboard", "Weikav Lucky65 V2", "weikav.com/waikv-software"],
    ["havit", "mouse", "Houyi-M5 Pro", "houyi.bykc.com.cn"],
    ["havit", "mouse", "HV-MS1023", "havitsmart.com/pages/driver-download"],
    ["onikuma", "mouse", "ONIKUMA DM10", "dm10.yjx2012.com"],
    ["onikuma", "keyboard", "Onikuma MT707", "www.onikuma.rdmctmzt.com"],
    ["onikuma", "keyboard", "G26", "www.onikuma.com/software-downloads"],
    ["asus-rog", "keyboard", "ROG Azoth X", "gearlink.asus.com"],
    ["asus-rog", "mouse", "ROG Harpe II Ace", "gearlink.asus.com"],
    ["razer", "keyboard", "Razer Huntsman V3 Pro TKL", "synapse.razer.com"],
    ["scyrox", "mouse", "Scyrox V8", "www.scyrox.net"],
    ["epomaker", "mouse", "EPOMAKER CarbonX", "controlhub.top/Epomaker"],
    ["epomaker", "mouse", "EPOMAKER Click", "hub.epomaker.com"],
    ["luminkey", "keyboard", "LUMINKEY Magger68 Plus", "luminkey.club"],
    ["luminkey", "keyboard", "LUMINKEY65", "usevia.app"],
    ["luminkey", "keyboard", "LUMINKEY Nova Mini Ultra", "vial.rocks"],
    ["luminkey", "keyboard", "LUMINKEY98", "www.luminkey.com/pages/user-guide"],
    ["weikav", "keyboard", "Weikav EG75", "hub.xsyd.top"],
  ];
  for (const [b, c, m, url] of cases) expect([m, u(b, c, m)]).toEqual([m, url]);
  expect(siteFor("razer", "keyboard", "Razer BlackWidow V4")).toBeNull();
  expect(SITES.every((s) => onSite(s, s.url))).toBe(true);
  expect(new Set(SITES.map((s) => s.key)).size).toBe(SITES.length);
});
test("ayar sayfası dar pencerede istediği genişliğe göre küçülür", async () => {
  const z = (k: string, w: number, h: number) =>
    zoomFor(
      SITES.find((s) => s.key === k)!,
      w,
      h,
    );
  for (const [k, w, h] of [
    ["aula", 1600, 950],
    ["wooting", 1440, 810],
    ["akko-klavye", 1280, 700],
  ] as const) {
    const f = z(k, 1216, 650);
    expect(1216 / f).toBeGreaterThanOrEqual(w - 1);
    expect(650 / f).toBeGreaterThanOrEqual(h - 1);
  }
  expect(z("akko-klavye", 1900, 950)).toBe(1);
  expect(z("aula", 300, 100)).toBe(0.5);
  expect(z("aula", 0, 0)).toBe(1);
});
test("Attack Shark R1: adsız alıcı ve kablo tanınır, model ve pil okunur, doğru sayfa açılır", async () => {
  const list = (productId: number, product = "2.4G Wireless Device") =>
    groupDevices(
      [
        [1, 6],
        [1, 2],
        [1, 0x80],
      ].map(([usagePage, usage], i) => ({ vendorId: 0x1d57, productId, product, manufacturer: "Beken", usagePage, usage, interface: i })),
    );
  for (const id of [0xfa55, 0xfa60, 0xfa61])
    for (const n of ["2.4G Wireless Device", "USB Device", ""]) {
      const [d] = list(id, n);
      expect(d).toMatchObject({ category: "mouse", brandId: null, maybe: ["attack-shark", "delux", "vortexseries"], name: "Attack Shark / Delux / VortexSeries mouse" });
      expect(deviceSite(d!, undefined)?.key).toBe("shark-indir");
      expect(mainDevices([d!], { sessions: {}, showUnknown: false, picks: {} })).toHaveLength(1);
    }
  const p = (title: string, vendor: string) => ({ title, vendor, type: "Mouse", image: "x", handle: title }),
    d = list(0xfa60)[0]!;
  expect(pickFits(d, p("Delux M600 Pro", "Delux"))).toBe(true);
  expect(deviceSite(d, p("Delux M600 Pro Mouse", "Delux"))?.key).not.toBe("shark-indir");
  expect(list(0xfa60, "Delux M600 Pro")[0]!.brandId).toBe("delux");
  const key = (m: string) => siteFor("attack-shark", "mouse", `ATTACK SHARK ${m} Gaming Mouse`)?.key;
  for (const m of ["R1", "R1 SUPERLIGHT", "X3", "X3 MAX", "X11", "X11SE", "X11 SE", "X6", "G3", "G3 PRO", "V3 PRO", "V6", "X8 SE"]) expect([m, key(m)]).toEqual([m, "shark-indir"]);
  for (const m of ["X11 PRO V2", "X11 ULTRA", "R11 ULTRA", "RS3 ULTRA", "X8 ULTRA", "V5", "F1 AIR"]) expect([m, key(m)]).toEqual([m, "shark-mouse"]);
  for (const m of ["X3 PRO", "R2", "R3", "X1"]) expect([m, key(m)]).toEqual([m, "shark-eski"]);
  // Windows'un gösterdiği arayüz: ayar kanalı yok, hiçbir şey yazılmamalı.
  const on = new Set<(e: unknown) => void>(),
    wrote: number[] = [],
    dev = {
      vendorId: 0x1d57,
      productId: 0xfa60,
      productName: "2.4G Wireless Device",
      opened: false,
      collections: [
        [1, 0x80],
        [12, 1],
      ].map(([usagePage, usage]) => ({ usagePage, usage, type: 0, children: [], inputReports: [], outputReports: [], featureReports: [] })),
      open: async () => {
        dev.opened = true;
      },
      close: async () => {},
      addEventListener: (_: string, f: (e: unknown) => void) => {
        on.add(f);
      },
      removeEventListener: (_: string, f: (e: unknown) => void) => {
        on.delete(f);
      },
      sendReport: async (i: number) => {
        wrote.push(i);
      },
      sendFeatureReport: async (i: number) => {
        wrote.push(i);
      },
      receiveFeatureReport: async () => {
        throw new Error("yok");
      },
    };
  const c = pickSession([dev as unknown as HIDDevice], "mouse")!.client as import("../src/shared/types").MouseClient;
  await c.open!();
  setTimeout(() => on.forEach((f) => f({ device: dev, reportId: 3, data: new DataView(new Uint8Array([0x10, 0x40, 1, 7]).buffer) })), 50);
  const st = (await c.readStatus()) as import("../src/shared/types").MouseState;
  expect(st).toMatchObject({ name: "Attack Shark R1", batteryPercent: 70, pollingRates: [] });
  expect(st.dpiLimits).toBeUndefined();
  expect(wrote).toEqual([]);
});
test("GK50 Pro kulaklık değil mikrofondur; sürücünün bildirdiği tür karttakini düzeltir", async () => {
  const l = [
      { kind: "audiooutput", label: "Hoparlör (GK50 Pro) (31b2:0011)", deviceId: "a" },
      { kind: "audioinput", label: "Mikrofon (GK50 Pro) (31b2:0011)", deviceId: "b" },
    ],
    h = audioDevices(l);
  expect(h).toEqual([]);
  expect(micDevices(l, h)).toMatchObject([{ name: "GK50 Pro", category: "mic", brandId: "havit" }]);
  expect(audioDevices([{ kind: "audiooutput", label: "Kulaklık (fifine H13) (3142:0a13)", deviceId: "c" }])).toHaveLength(1);
  const raw = [6, 2].map((usage, i) => ({ vendorId: 0x9998, productId: 1, product: "2.4G Wireless Device", usagePage: 1, usage, interface: i })),
    s = { raw, audio: [], showDemo: false, custom: [] },
    id = allDevices(s)[0]!.id;
  expect(allDevices(s)[0]!.category).toBe("keyboard");
  expect(allDevices({ ...s, sessions: { [id]: { kind: "mouse", client: {} } } as never })[0]!.category).toBe("mouse");
});
test("tanınmayan klavye gizlenmez, tanınan varsa araya karışmaz", async () => {
  const s = { sessions: {}, showUnknown: false, picks: {}, custom: [] };
  const r = (vendorId: number, product: string, usage: number) => ({ vendorId, productId: 1, product, usagePage: 1, usage, interface: 0 }),
    show = (...l: ReturnType<typeof r>[]) => mainDevices(groupDevices(l), s).map((d) => d.vendorId);
  expect(show(r(0x9991, "USB DEVICE", 6))).toEqual([0x9991]);
  expect(show(r(0x9991, "", 6), r(0x1d57, "", 2))).toHaveLength(2);
  expect(show(r(0x9991, "USB DEVICE", 6), r(0x9992, "Ducky One 3", 6))).toEqual([0x9992]);
  expect(show(r(0x9991, "Webcam", 0))).toEqual([]);
});
test("bütün cihazlar, klavye ve mouse arayüzü hangi sırada gelirse gelsin doğru türde tanınır", async () => {
  const bad: string[] = [];
  for (const order of [
    [6, 2],
    [2, 6],
  ])
    for (const label of [null, "", "2.4G Wireless Device"])
      for (const extra of [true, false])
        for (const [vendorId, productId, product, kind, own] of rows) {
          const list = [...order.map((usage) => [1, usage] as const), [1, 128] as const, [12, 1] as const, ...(extra ? own : [])].map(([usagePage, usage], i) => ({
            vendorId,
            productId,
            product: label ?? product,
            usagePage,
            usage: usage ?? 1,
            interface: i,
          }));
          if (groupDevices(list)[0]!.category !== (kind === "k" ? "keyboard" : "mouse")) bad.push(`${vendorId.toString(16)}:${productId.toString(16)} ${product}`);
        }
  expect(bad).toEqual([]);
});
test("adı belirsiz cihazın türü yanındaki cihazdan ve kullanıcının düzeltmesinden bulunur", async () => {
  const base = { audio: [], showDemo: false, custom: [] },
    r = (vendorId: number, product: string, ...u: number[]) => u.map((usage, i) => ({ vendorId, productId: 1, product, usagePage: 1, usage, interface: i }));
  const kind = (raw: ReturnType<typeof r>, more = {}) => Object.fromEntries(allDevices({ ...base, raw, ...more }).map((d) => [d.vendorId, d.category]));
  expect(kind([...r(0x9991, "USB DEVICE", 6, 2), ...r(0x9992, "Ducky One 3 Keyboard", 6, 2)])).toEqual({ [0x9991]: "mouse", [0x9992]: "keyboard" });
  expect(kind([...r(0x9991, "USB DEVICE", 2, 6), ...r(0x9993, "Gaming Mouse", 2, 6)])).toEqual({ [0x9991]: "keyboard", [0x9993]: "mouse" });
  expect(kind([...r(0x9991, "USB DEVICE", 6), ...r(0x9992, "Ducky One 3 Keyboard", 6, 2)])[0x9991]).toBe("keyboard");
  expect(kind(r(0x9991, "USB DEVICE", 6, 2))[0x9991]).toBe("keyboard");
  expect(kind(r(0x9991, "USB DEVICE", 6, 2), { kinds: { "9991:0001:~~usbdevice": "mouse" } })[0x9991]).toBe("mouse");
});
test("basit Windows ayarları: yalnızca bilinen ad ve aralık gönderilir, cevap doğru okunur", async () => {
  expect([basicLine(), basicLine("speed", 12), basicLine("speed", 21), basicLine("speed", 1.5), basicLine("toString", 1), basicLine("speed|x", 3), basicLine("rate", "5")]).toEqual([
    "input",
    "input|speed|12",
    null,
    null,
    null,
    null,
    null,
  ]);
  expect(BASIC_KEYS.every((k) => basicLine(k, BASIC_DEFAULT[k]))).toBe(true);
  expect(parseBasic("ok;10;1;3;500;1;31")).toEqual(BASIC_DEFAULT);
  expect(parseBasic("err")).toBeNull();
  expect(parseBasic("ok;10;0;-1;500;1;31")?.lines).toBe(20);
});
test("ortak Logitech alıcısı mouse sayılır, mouse zaten takılıysa klavye olur", async () => {
  const b = { audio: [], showDemo: false, custom: [] },
    r = (vendorId: number, productId: number, product: string) => [6, 2].map((usage, i) => ({ vendorId, productId, product, usagePage: 1, usage, interface: i }));
  const kinds = (...l: ReturnType<typeof r>[]) => allDevices({ ...b, raw: l.flat() }).map((d) => [d.vendorId, d.category]);
  expect(kinds(r(0x046d, 0xc547, "USB Receiver"))).toEqual([[0x046d, "mouse"]]);
  expect(new Map(kinds(r(0x046d, 0xc547, "USB Receiver"), r(0x373b, 0x1015, "ATK F1 PRO MAX")) as [number, string][]).get(0x046d)).toBe("keyboard");
  // Sürücü kitaplığında mouse diye geçen klavyeler.
  for (const [vendorId, productId, product] of [[0x0b05, 0x1a85, "ROG Azoth"], [0x31e3, 0x1322, "Wooting 60HE+"], [0x1caa, 0x0806, ""], [0x3879, 0x0806, "K-001"], [0x1a2c, 0x9605, "USB Device"]] as const)
    expect(kinds(r(vendorId, productId, product))).toEqual([[vendorId, "keyboard"]]);
});

test("mikrofonlar tanınır, kol ve paketler elenir; markaların mousepad, fan ve ses kartı görünmez", async () => {
  const k = (t: string, y = "") => kindOf(t, y);
  expect([
    k("FIFINE Ampligame AMX3 USB/XLR Dynamic Microphone", "Microphones"),
    k("FIFINE T669PRO1 USB Condenser Microphone Kit with Boom Arm Stand", "Microphones"),
    k("MAONO T1 Plus Wireless Lavalier Microphone【US Only】"),
    k("HyperX QuadCast 2 S", "Microphones"),
  ]).toEqual(Array(4).fill("Microphone"));
  expect([
    k("FIFINE BM66PRO RGB Metal Mic Boom Arm Stand"),
    k("FIFINE AmpliGame SC9 Audio Interface for XLR Microphone", "Audio Mixers"),
    k("FIFINE Streaming & Gaming Pro Bundle Kit: AM8T Microphone + SC3 Audio Mixer", "Microphones"),
    k("HX3D Keycap - Capy Holidays", "3D Print"),
  ]).toEqual([null, null, null, null]);
  expect(k("fifine H9 USB/3.5mm Gaming Headset")).toBe("Headset");
  const shop = SHOPS.find((s) => s.brand === "FIFINE")!,
    p = (title: string, type: string, vendor = "x"): Product => ({ title, type, vendor, image: "x", handle: title }),
    mics = cleanShop([p("FIFINE Ampligame AMX3 USB/XLR Dynamic Microphone", "Microphones"), p("FIFINE K669C XLR Condenser Microphone", "Microphones")], shop);
  expect(mics.map((x) => `${x.type}/${x.title}`)).toEqual(["Microphone/FIFINE Ampligame AMX3", "Microphone/FIFINE K669C"]);
  expect(matchProduct(mics, { name: "FIFINE K669C", brand: "FIFINE", category: "mic" })?.title).toBe("FIFINE K669C");
  expect(
    [
      "Pulsar ES2 Mousepad/Mousepad",
      "APNX FP1 Kasa Fanı/Kasa Fanı",
      "Arbiter Studio TENKO ARC 60 8K HE PCB (Manyetik Switch \\/ HE)/Keyboard",
      "AFUL Iceborne DAC-AMP Ses Kartı/Headphone",
      "ATK 8K Dongle/Mouse",
      "Wraith Grip Tape V2/Mouse",
    ].map((x) => {
      const i = x.lastIndexOf("/");
      return isGear(p(x.slice(0, i), x.slice(i + 1)));
    }),
  ).toEqual(Array(6).fill(false));
  expect(
    [
      "Wraith W65 Klavye (Manyetik Switch / HE)/Keyboard",
      "VXE Dragonfly R1 Wireless Mouse/Mouse",
      "7HZ Zero: 2 IEM Kulaklık/Headphone",
      "Fantech Helios II Pro/Mouse",
      "FURYCUBE G11 Kablosuz Mouse/Mouse",
      "Keychron K2 HE Switch Edition/Keyboard",
    ].map((x) => {
      const i = x.lastIndexOf("/");
      return isGear(p(x.slice(0, i), x.slice(i + 1)));
    }),
  ).toEqual(Array(6).fill(true));
});
