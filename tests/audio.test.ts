import { ownProduct } from "../electron/products"; import { matchProduct, shortTitle } from "../src/core/products";
import { mkdtemp } from "node:fs/promises"; import { tmpdir } from "node:os"; import path from "node:path";
import { expect, test } from "vitest";
import type { ChildProcess } from "node:child_process"; import { EventEmitter } from "node:events"; import { stat } from "node:fs/promises"; import { connect } from "node:net";
import { createSound, parseMic } from "../electron/sound"; import { endpointOf, soundKey, TalkGate } from "../src/core/engine";
import { MODES, plainLabel } from "../src/core/audio"; import { BRANDS, findBrand } from "../src/core/catalog";
import { audioDevices, micDevices } from "../src/core/enumeration"; import { siteFor, SITES } from "../src/core/sites"; import { groupDevices } from "../src/core/enumeration"; import { deviceSite, mainDevices } from "../src/core/store";
test("mikrofon kartı: kulaklığınki ayrı çıkmaz, sanal ve kamera sayılmaz", () => {
  const i = (label: string, kind = "audioinput") => ({ kind, label, deviceId: label }), l = [i("Kulaklık (USB Audio) (0951:16ed)", "audiooutput"), i("Mikrofon (USB Audio) (0951:16ed)"), i("Mikrofon (2- fifine Microphone) (3142:0c88)"), i("CABLE Output (VB-Audio Virtual Cable)"), i("Mikrofon (HD Webcam) (1111:2222)"), i("Mikrofon (Realtek(R) Audio)")];
  const m = micDevices(l, audioDevices(l)); expect(m.map((x) => [x.name, x.category])).toEqual([["fifine Microphone", "mic"], ["Bilgisayarın mikrofonu", "mic"]]); expect(plainLabel("Mikrofon (USB Audio) (0951:16ed)")).toBe("Mikrofon (USB Audio)");
});
const fake = (log: string[], answer: (l: string) => string) => (pipe: string) => { const c = connect(path.join(tmpdir(), pipe), () => c.write("ready\n")); let b = ""; c.on("data", (d) => { b += d; for (let i = b.indexOf("\n"); i >= 0; i = b.indexOf("\n")) { const l = b.slice(0, i); b = b.slice(i + 1); log.push(l); c.write(`${answer(l)}\n`); } }); return new EventEmitter() as unknown as ChildProcess; };
const e = (s: string) => Buffer.from(s).toString("base64"), has = (f: string) => stat(f).then(() => true, () => false);
test("ses modu: başka çıkışa alınır, kapanınca geri döner, yarım kalan düzeltilir", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "k-")), log: string[] = [], file = path.join(dir, "ses-geri-al.json");
  let list = `ok|${e("H")};${e("Kulaklık (HyperX)")};1|${e("M")};${e("LG (NVIDIA High Definition Audio)")};0|${e("R")};${e("Hoparlör (Realtek(R) Audio)")};0`;
  const s = createSound(dir, fake(log, (l) => (l.startsWith("list") ? list : l.startsWith("route") ? "ok;40;0" : l.startsWith("mic") ? "70;0" : l.startsWith("cut") ? "ok;24" : "ok")));
  expect(await s.route("Kulaklık (HyperX)")).toBeNull(); expect(log.at(-1)).toBe(`route|${e("R")}|${e("H")}|${e("H")}`); expect(await has(file)).toBe(true);
  expect(await s.sync()).toBe(true); await s.unroute(); expect(log.at(-1)).toBe("unroute|1"); expect(await has(file)).toBe(false);
  expect(await s.route("Yok")).toContain("görünmüyor"); list = list.split("|").slice(0, 2).join("|"); expect(await s.route("Kulaklık (HyperX)")).toContain("başka bir ses çıkışı");
  expect(await s.gate("Mik")).toBe(true); expect(await s.cut(24)).toBe(24); await s.repair(); expect(log.at(-1)).toBe(`mic|${e("Mik")}|70|`); expect(await has(file)).toBe(false);
  const none = createSound(dir, () => null); expect(await none.mic("x")).toBeNull(); expect(await none.route("x")).toContain("ulaşılamadı");
});
test("HID ve ses listesindeki aynı kulaklık tek anahtar, iki çıkıştan kullanılan seçilir", () => {
  const i = (label: string, deviceId = label) => ({ kind: "audiooutput", label, deviceId }) as MediaDeviceInfo, chat = i("Kulaklık (fifine H13 Chat) (3142:0a13)"), game = i("Hoparlör (fifine H13 Game) (3142:0a13)");
  const a = audioDevices([game, chat]), h = groupDevices([{ vendorId: 0x3142, productId: 0x0a13, product: "fifine H13", serialNumber: "S1" }])[0]!; expect(a).toHaveLength(1); expect(a[0]!.name).not.toMatch(/chat|game/i); expect(soundKey(h)).toBe(soundKey(a[0]!)); expect(h.id).not.toBe(a[0]!.id);
  expect(endpointOf(h, "audiooutput", [chat, game])).toBe(game); expect(endpointOf(h, "audiooutput", [i(`Varsayılan - ${chat.label}`, "default"), chat, game])).toBe(chat);
});
test("mikrofon kapısı: konuşurken açık, susunca kısık, tek tıkırtıda açılmaz", () => {
  const g = new TalkGate(); let flips = 0; for (let i = 0; i < 69; i++) if (g.feed(0)) flips++; expect([g.open, flips]).toEqual([true, 0]); g.feed(0); expect(g.open).toBe(false);
  for (let i = 0; i < 12; i++) g.feed(1); expect(g.open).toBe(false); g.feed(0.9); g.feed(0); expect(g.open).toBe(false); g.feed(0.9); g.feed(0.9); expect(g.open).toBe(true);
  expect(parseMic("73;1\n")).toEqual({ volume: 73, muted: true }); expect(parseMic("missing")).toBeNull(); expect(MODES).toHaveLength(4);
});
test("Wraith W1 mouse, diğer Wraith'ler klavye", () => {
  const both = (vendorId: number, productId: number, product: string) => groupDevices([{ vendorId, productId, product, usagePage: 1, usage: 6, interface: 0 }, { vendorId, productId, product, usagePage: 1, usage: 2, interface: 1 }])[0]!;
  expect([both(0x093a, 0x522c, "2.4G Wireless Device"), both(0x1234, 5, "Wraith W1"), both(0x093a, 7, "Wraith W1 8K Dongle"), both(0x2e3c, 0xc365, "USB Device"), both(0x2e3c, 1, "Wraith W65")].map((d) => [d.category, deviceSite(d, undefined)?.key])).toEqual([["mouse", "wraith-mouse"], ["mouse", "wraith-mouse"], ["mouse", "wraith-mouse"], ["keyboard", "wraith-klavye"], ["keyboard", "wraith-klavye"]]);
});
test("her modelin kendi sayfası", () => {
  const k = (b: string, c: "mouse" | "keyboard" | "audio", m: string) => siteFor(b, c, m)?.url;
  expect(k("vgn", "mouse", "VGN Dragonfly F1 Pro")).toBe("https://hub.vgnlab.com/"); expect(k("vgn", "keyboard", "VGN A75 Pro")).toBe("https://vgn.rongyuan.tech/"); expect(k("vgn", "keyboard", "VGN V98Pro V2")).toBe("https://hub.vgnlab.com/"); expect(k("vgn", "audio", "VGN Siren V2")).toBe("https://hub.vgnlab.com/");
  expect(k("xrades", "keyboard", "Xrades XR98 V2")).toBe("https://www.illumipc.com/"); expect(k("xrades", "mouse", "Xrades V3 PRO")).toContain("V3gamingmouse"); expect(siteFor("xrades", "mouse", "Xrades VIPER")).toMatchObject({ download: true }); expect(k("aula", "keyboard", "AULA HERO 68 HE")).toContain("hero"); expect(k("aula", "keyboard", "AULA F75")).toContain("hub.aulacn");
  const ids = new Set(BRANDS.map((b) => b.id)); for (const b of ["vgn", "xrades", "aula", "akko", "monsgeek", "g-wolves", "royal-kludge", "nuphy", "attack-shark", "dareu", "ajazz", "yunzii", "corsair", "fgg-madlions"]) expect(ids.has(b), b).toBe(true);
});
test("Rampage ve FURYCUBE: tür, ad ve ayar sayfası", () => {
  const p = (title: string, vendor: string, type = "") => ownProduct({ title, vendor, type, image: "x", handle: title }, vendor)[0];
  const R = (t: string, y = "") => p(t, "Rampage", y), f = (t: string) => p(t, "FURYCUBE");
  expect([R("ZENITH PRO - 4000 Hz Kablosuz Oyuncu Mouse")?.type, R("KENPACHI - Hot Swap Türkçe Gri", "Klavye Setleri")?.type, R("Kablosuz RGB Şarj Standlı Siyah Mouse")?.type, R("RM-K1 PULSAR - RGB 7.1 Surround Oyuncu Kulaklığı")?.type, R("Rm-H19 Holder Kulaklık İçin Stand-Siyah"), R("Rm-K44 Zengibar Uyumlu Kulaklık Pedi- Siyah"), R("LYNX- 50*50 cm Gaming Mouse Pad", "Mouse Pad"), R("Rampage RGB Anahtarlık Pudding Keycap")]).toEqual(["Mouse", "Keyboard", "Mouse", "Headset", undefined, undefined, undefined, undefined]);
  expect([shortTitle(R("ZENITH PRO - 4000 Hz Kablosuz Oyuncu Mouse")!), shortTitle(R("Smx-R44 V2 Makrolu 12800 Dpi Oyuncu Mouse-Mavi")!), shortTitle(R("Kb-277 Omni Type C RGB Mini Oyuncu Klavyesi-Siyah")!), shortTitle(f("FURYCUBE G16 Pro Lightweight Wireless Gaming Mouse")!), shortTitle(f("FURYCUBE M35HE Hall Effect Magnetic Switch Gaming Keyboard")!)]).toEqual(["Rampage ZENITH PRO", "Rampage Smx-R44 V2", "Rampage Kb-277 Omni Type C", "FURYCUBE G16 Pro", "FURYCUBE M35HE"]);
  const k = (c: "mouse" | "keyboard", m: string) => siteFor("furycube", c, m)?.key; expect([k("keyboard", "M68HE v2"), k("keyboard", "M68HE"), k("keyboard", "M68HE(XS)"), k("keyboard", "AE75HE"), k("keyboard", "AE75 PRO"), k("keyboard", "F75"), k("mouse", "G11"), k("mouse", "G11X"), k("mouse", "G13S"), k("mouse", "G13 PRO"), k("mouse", "R7 Lightweight"), k("mouse", "R7 WIRED"), k("mouse", "G3")]).toEqual(["fury-he", "fury-he-eski", "fury-xs", "fury-he", "fury-indir", "fury-indir", "fury-mouse", "fury-hub", "fury-mouse", "fury-hub", "fury-hub", "fury-indir", "fury-indir"]);
  expect(siteFor("rampage", "audio")).toMatchObject({ download: true }); expect(findBrand({ vendorId: 0, name: "FURYCUBE G9 PRO", manufacturer: "" })?.id).toBe("furycube"); expect(findBrand({ vendorId: 0, name: "Fruycube F75", manufacturer: "" })?.id).toBe("furycube");
  const list = [f("FURYCUBE G9 Pro Lightweight Wireless Gaming Mouse")!, f("FURYCUBE G13S Wireless Gaming Mouse with Swappable Battery")!]; expect(matchProduct(list, { name: "FURYCUBE G9 PRO Mouse", brand: "FURYCUBE", category: "mouse" })?.title).toContain("G9 Pro");
  const d = { ...groupDevices([{ vendorId: 0x258a, productId: 9, product: "Gaming Mouse", usagePage: 1, usage: 2 }])[0]! }; expect(deviceSite(d, R("SPEAR V2 - 12800 Dpi Mouse"))?.key).toBe("rampage-indir");
});
test("yeni markalar tanınır, benzer adlar karışmaz", () => {
  const b = (name: string, vendorId = 0, manufacturer = "") => findBrand({ vendorId, name, manufacturer })?.name;
  expect([b("HAWK HK258 Gaming Keyboard"), b("HK410 Keyboard"), b("XRADES Gaming Mouse"), b("X-Rades X1"), b("Quantum Gaming Mechacore"), b("Bloody V8", 0x09da), b("MAD68 V2", 0x373b), b("MADLIONS Keyboard"), b("AULA F75"), b("Darmoshark M3")]).toEqual(["Hawk", "Hawk", "Xrades", "Xrades", "Quantum Gaming", "A4Tech / Bloody", "FGG Madlions", "FGG Madlions", "AULA", "Darmoshark"]); expect(b("USB Keyboard")).toBeUndefined();
});
test("marka sayfaları doğru cihaza açılır", () => {
  const dev = (vendorId: number, product: string, usage: number) => groupDevices([{ vendorId, productId: 9, product, usagePage: 1, usage }])[0]!;
  expect(deviceSite(dev(0x373b, "MAD68 V2", 6), undefined)).toMatchObject({ url: "https://v2-hub.fgg.com.cn/#/hub", first: true }); expect(deviceSite(dev(0x373b, "ATK RS7 Air", 6), undefined)?.first).toBeUndefined(); expect(SITES.filter((s) => s.first).map((s) => s.name)).toEqual(["Wraith", "Wraith W1", "FGG HUB (ilk sürüm)", "FGG HUB V2", "Xrades", "Xrades V3", "Ulugames", "Smailwolf", "FURYCUBE M68HE (XS)", "FURYCUBE HE V2", "FURYCUBE M30HE ve M68HE", "FURYCUBE Mouse", "FURYCUBE Control HUB"]); expect(siteFor("razer", "mouse")).toBeNull(); expect(SITES.every((s) => s.url.startsWith("https://"))).toBe(true);
  const s = { sessions: {}, showUnknown: false, picks: {}, custom: [] }; expect(mainDevices([dev(0x258a, "Gaming Keyboard", 6), dev(0x1111, "USB Receiver", 2)], s)).toHaveLength(2); expect(mainDevices([dev(0x258a, "Gaming Keyboard", 6), dev(0x1111, "USB Receiver", 6)], s)).toHaveLength(1);
});
test("ses modu: çalan sesin düzeyi okunur, hata sync'i durdurur", async () => {
  let say = "ok;0.4200;0.1000"; const s = createSound(await mkdtemp(path.join(tmpdir(), "ses-")), fake([], () => say)); expect(await s.sync()).toBe(true); expect(s.peak()).toBe(0.42); expect(s.reach()).toBe(0.1); say = "changed"; expect(await s.sync()).toBe(false); expect(s.peak()).toBe(0);
});
