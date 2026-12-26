import { mkdtemp } from "node:fs/promises"; import { tmpdir } from "node:os"; import path from "node:path";
import { expect, test } from "vitest";
import type { ChildProcess } from "node:child_process"; import { EventEmitter } from "node:events"; import { stat } from "node:fs/promises"; import { connect } from "node:net";
import { createSound, parseMic } from "../electron/sound"; import { TalkGate } from "../src/core/engine";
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
test("yeni markalar tanınır, benzer adlar karışmaz", () => {
  const b = (name: string, vendorId = 0, manufacturer = "") => findBrand({ vendorId, name, manufacturer })?.name;
  expect([b("HAWK HK258 Gaming Keyboard"), b("HK410 Keyboard"), b("XRADES Gaming Mouse"), b("X-Rades X1"), b("Quantum Gaming Mechacore"), b("Bloody V8", 0x09da), b("MAD68 V2", 0x373b), b("MADLIONS Keyboard"), b("AULA F75"), b("Darmoshark M3")]).toEqual(["Hawk", "Hawk", "Xrades", "Xrades", "Quantum Gaming", "A4Tech / Bloody", "FGG Madlions", "FGG Madlions", "AULA", "Darmoshark"]); expect(b("USB Keyboard")).toBeUndefined();
});
test("marka sayfaları doğru cihaza açılır", () => {
  const dev = (vendorId: number, product: string, usage: number) => groupDevices([{ vendorId, productId: 9, product, usagePage: 1, usage }])[0]!;
  expect(deviceSite(dev(0x373b, "MAD68 V2", 6), undefined)).toMatchObject({ url: "https://v2-hub.fgg.com.cn/#/hub", first: true }); expect(deviceSite(dev(0x373b, "ATK RS7 Air", 6), undefined)?.first).toBeUndefined(); expect(SITES.filter((s) => s.first).map((s) => s.name)).toEqual(["Wraith", "Wraith W1", "FGG HUB", "Xrades", "Xrades V3"]); expect(siteFor("razer", "mouse")).toBeNull(); expect(SITES.every((s) => s.url.startsWith("https://"))).toBe(true);
  const s = { sessions: {}, showUnknown: false, picks: {}, custom: [] }; expect(mainDevices([dev(0x258a, "Gaming Keyboard", 6), dev(0x1111, "USB Receiver", 2)], s)).toHaveLength(1);
});
