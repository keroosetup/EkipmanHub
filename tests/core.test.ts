import { beforeEach, expect, test } from "vitest";
import { createDemoMouse, DEMO_KEYBOARD, DEMO_MOUSE } from "../src/adapters/demo";
import { resolveDriver, type DriverModule } from "../src/adapters/registry";
import { BRANDS, findBrand } from "../src/core/catalog";
import { audioDevices, groupDevices } from "../src/core/enumeration";
import { linkState } from "../src/core/link-state";
import { BounceDetector, pollingStats, suggestedDeadzone } from "../src/core/measure";
import { parseProfile, profileFileName, type Profile } from "../src/core/profiles";
import { applyKeys, applyProfile, applySetting, connect, snapshot, useHub } from "../src/core/store";
import { closeOpenKeys } from "../src/ui/MacroPage";
import type { MouseClient, MouseState } from "../src/core/types";
import { layoutFor } from "../src/ui/DeviceArt";
import { closeTab, openDevice } from "../src/core/store";
import spec from "./brands.json";

const session = (id: string) => useHub.getState().sessions[id]!;
const mouse = () => session(DEMO_MOUSE.id).status as MouseState;
beforeEach(() => useHub.setState({ sessions: {}, raw: [], audio: [], custom: [], showDemo: true }));

test("istenen her marka katalogda bir kez var", () => {
  for (const name of spec) expect(BRANDS.filter((b) => b.name === name), name).toHaveLength(1);
  expect(new Set(BRANDS.map((b) => b.id)).size).toBe(BRANDS.length);
});
test("yalnızca klavye, mouse, kulaklık ve mikrofon üreten markalar var", () => {
  for (const b of BRANDS) { expect(b.categories.length, b.name).toBeGreaterThan(0); expect(b.categories.every((c) => ["keyboard", "mouse", "audio", "mic"].includes(c)), b.name).toBe(true); }
  for (const name of ["AbyssGaming", "Gateron", "LeadJoy", "OBSBOT", "APNX", "SMSL", "Topping", "X-Raypad", "Wicked Cushions"]) expect(BRANDS.some((b) => b.name === name), name).toBe(false);
  for (const c of ["keyboard", "mouse", "audio", "mic"] as const) expect(BRANDS.filter((b) => b.categories.includes(c)).length, c).toBeGreaterThan(15);
});
test("marka tanıma", () => {
  const f = (name: string, vendorId = 1, manufacturer = "") => findBrand({ name, vendorId, manufacturer })?.name;
  expect(f("ATK RS7 Air")).toBe("ATK"); expect(f("ATK68 RX")).toBe("ATK"); expect(f("VXE R1 Pro Max")).toBe("VXE"); expect(f("VGN F1 V5")).toBe("VGN");
  expect(f("Wraith W65")).toBe("Wraith"); expect(f("XVX M67")).toBe("XVX"); expect(f("MAD68")).toBe("FGG Madlions"); expect(f("WLmouse Beast G")).toBe("WLMouse");
  expect(f("2.4G Receiver", 0x3554)).toBeUndefined(); expect(f("USB Keyboard")).toBeUndefined(); expect(f("G Pro", 0x046d)).toBe("Logitech G");
});
test("bir cihazın arayüzleri tek kayıt olur, iki eş cihaz ayrı kalır", () => {
  const a = { vendorId: 0x3554, productId: 0xf58a, product: "VXE Mouse 1K Dongle" };
  const l = groupDevices([{ ...a, usagePage: 1, usage: 2, interface: 0, serialNumber: "1" }, { ...a, usagePage: 0xff02, usage: 2, interface: 1, serialNumber: "1" }, { ...a, usagePage: 1, usage: 2, interface: 0, serialNumber: "2" }]);
  expect(l).toHaveLength(2); expect(l[0]).toMatchObject({ category: "mouse", transport: "dongle-24ghz", brandId: "vxe" }); expect(l[0]!.interfaces).toHaveLength(2);
});
test("adsız ve bozuk kayıtlar programı düşürmez", () => {
  expect(groupDevices([{ vendorId: 0, productId: 0 }, null as never, { vendorId: 5, productId: 6 }])).toMatchObject([{ name: "Bilinmeyen cihaz 0005:0006" }]);
});
test("Bluetooth yolu ve USB ses aygıtı", () => {
  expect(groupDevices([{ vendorId: 1, productId: 2, product: "Klavye", path: "\\\\?\\HID#{00001812-0000-1000-8000-00805f9b34fb}_Dev" }])[0]!.transport).toBe("bluetooth");
  expect(audioDevices([{ kind: "audiooutput", label: "Kulaklık (Moondrop Dawn Pro) (2fc6:f06a)", deviceId: "x" }, { kind: "audiooutput", label: "LG (NVIDIA)", deviceId: "y" }])).toMatchObject([{ name: "Moondrop Dawn Pro", vendorId: 0x2fc6, brandId: "moondrop" }]);
});
test("dongle durum makinesi", () => {
  const f = (present: boolean, transport: "dongle-24ghz" | "usb-wired" | "usb" | "bluetooth", online: boolean | null) => linkState({ present, transport, online });
  expect(f(false, "dongle-24ghz", true)).toBe("DISCONNECTED"); expect(f(true, "dongle-24ghz", false)).toBe("DONGLE_ONLY_IDLE"); expect(f(true, "dongle-24ghz", true)).toBe("CONNECTED_WIRELESS");
  expect(f(true, "usb-wired", null)).toBe("CONNECTED_WIRED"); expect(f(true, "dongle-24ghz", null)).toBe("UNKNOWN"); expect(f(true, "usb", null)).toBe("UNKNOWN");
});
test("ayar yazılır, geri okunur, sınır dışı değer cihaza gitmez", async () => {
  await connect(DEMO_MOUSE.id);
  expect(await applySetting(DEMO_MOUSE.id, "polling", 4000)).toBe(true); expect(mouse().pollingRateHz).toBe(4000); expect(session(DEMO_MOUSE.id).outcomes.polling).toEqual({ state: "verified" });
  for (const [k, v] of [["polling", 3000], ["debounce", 21], ["debounce", NaN], ["dpi", { stages: [] }], ["dpi", { stages: [{ x: 30000, y: 800 }] }], ["dpi", { stages: [{ x: NaN, y: 800 }] }], ["buttons", { "Sol tuş": "Sağ tık" }], ["buttons", { "Yok": "Sol tık" }]] as const) {
    expect(await applySetting(DEMO_MOUSE.id, k, v), k).toBe(false); expect(session(DEMO_MOUSE.id).outcomes[k]!.state).toBe("error");
  }
  expect(mouse().pollingRateHz).toBe(4000); expect(mouse().dpiStages).toHaveLength(6);
  expect(await applySetting(DEMO_MOUSE.id, "buttons", { "İleri": "Makro 1" })).toBe(true); expect(mouse().buttons!["Sol tuş"]).toBe("Sol tık");
});
test("cihaz değeri kabul etmezse doğrulandı denmez", async () => {
  await connect(DEMO_MOUSE.id);
  (session(DEMO_MOUSE.id).client as MouseClient).setPollingRate = async () => {};
  expect(await applySetting(DEMO_MOUSE.id, "polling", 8000)).toBe(false); expect(session(DEMO_MOUSE.id).outcomes.polling).toEqual({ state: "mismatch", got: "1000" });
});
test("profil kaydet, dosyaya çevir, geri yükle; başka modele uygulanmaz", async () => {
  await connect(DEMO_MOUSE.id);
  const p = parseProfile(JSON.stringify(snapshot(DEMO_MOUSE.id, "FPS Rekabetçi")));
  await applySetting(DEMO_MOUSE.id, "polling", 8000); await applySetting(DEMO_MOUSE.id, "dpi", { stages: [{ x: 1600, y: 1600 }] }); await applySetting(DEMO_MOUSE.id, "lod", "High");
  const r = await applyProfile(DEMO_MOUSE.id, p);
  expect(r.failed).toEqual([]); expect(mouse()).toMatchObject({ pollingRateHz: 1000, lod: "Medium", dpiStages: [400, 800, 1600, 3200, 6400, 26000], activeDpiStage: 1 });
  await expect(applyProfile(DEMO_MOUSE.id, { ...p, device: { ...p.device, productId: 9 } })).rejects.toThrow("Başka modele");
  expect(profileFileName({ ...p, name: 'a/b:"c"' } as Profile)).toBe("Beast X düzeni a b c .json".replace(" .json", ".json"));
});
test("bozuk profil dosyaları anlaşılır hata verir", () => {
  for (const t of ["", "{", "null", "[]", '{"format":"x"}', '{"format":"uph-profile","version":1}', '{"format":"uph-profile","version":1,"device":{"vendorId":1,"productId":2},"settings":{},"keys":{"1:1":{"travel":99}}}']) expect(() => parseProfile(t), t).toThrow(/[a-zçğıöşü]/);
});
test("klavye: tuş bazlı yazma, sınır, profil dönüşü", async () => {
  const id = DEMO_KEYBOARD.id; await connect(id);
  const p = snapshot(id, "ilk")!; expect(Object.keys(p.keys!)).toHaveLength(61);
  expect(await applyKeys(id, ["2:1", "2:2"], { travel: 0.4, rt: { enabled: true, press: 0.1, release: 0.2 } })).toBe(true);
  expect(session(id).keys["2:1"]).toMatchObject({ travel: 0.4, rt: { enabled: true, press: 0.1, release: 0.2 } }); expect(session(id).keys["2:3"]!.travel).toBe(1.2);
  expect(await applyKeys(id, ["2:1"], { travel: 9 })).toBe(false); expect(session(id).keys["2:1"]!.travel).toBe(0.4);
  expect(await applySetting(id, "socd", [{ a: "2:1", b: "2:3", mode: "last" }])).toBe(true); expect(await applySetting(id, "socd", [{ a: "2:1", b: "2:1", mode: "last" }])).toBe(false);
  expect((await applyProfile(id, p)).failed).toEqual([]); expect(session(id).keys["2:1"]!.travel).toBe(1.2);
});
test("sürücü sırası: birebir, sonra aile, sonra genel ekran", async () => {
  const mk = (id: string, level: "exact" | "family", hit: boolean): DriverModule => ({ id, level, brandIds: [], open: async () => (hit ? { kind: "mouse", client: Object.assign(createDemoMouse(), { tag: id }) } : null) });
  const d = { ...DEMO_MOUSE, demo: true };
  expect(((await resolveDriver(d, [mk("f", "family", true), mk("e", "exact", true)]))!.client as never as { tag: string }).tag).toBe("e");
  expect(await resolveDriver(d, [mk("e", "exact", false)])).toBeNull();
});
test("ölçümler", () => {
  expect(pollingStats(Array.from({ length: 200 }, (_, i) => i)).hz).toBe(1000); expect(pollingStats(Array.from({ length: 200 }, (_, i) => i * 8)).hz).toBe(125);
  expect(pollingStats([1, 2]).hz).toBe(0); expect(pollingStats([...Array.from({ length: 100 }, (_, i) => i), ...Array.from({ length: 100 }, (_, i) => 5000 + i)]).hz).toBe(1000);
  const b = new BounceDetector(50); expect(b.down(0, 0)).toBeNull(); b.release(0, 30); expect(b.down(0, 40)).toBe(10); b.release(0, 90); expect(b.down(0, 290)).toBeNull(); expect(suggestedDeadzone(0.05)).toBe(0.07);
  expect(closeOpenKeys([{ type: "down", key: "A", delayMs: 0 }]).at(-1)).toMatchObject({ type: "up", key: "A" });
});
test("klavye çizimi ve sekmeler", () => {
  expect(["ATK RS7 Air", "ATK68 RX", "Wraith W65", "XVX M67", "MAD68", "60HE"].map(layoutFor)).toEqual(["75", "65", "65", "65", "65", "60"]);
  openDevice(DEMO_MOUSE.id); openDevice(DEMO_KEYBOARD.id); openDevice(DEMO_MOUSE.id); expect(useHub.getState().tabs).toEqual([DEMO_MOUSE.id, DEMO_KEYBOARD.id]);
  closeTab(DEMO_MOUSE.id); expect(useHub.getState()).toMatchObject({ tabs: [DEMO_KEYBOARD.id], view: { page: "home" } });
});
test("ışık denetleyicisi oyun kolu sayılmaz", () => {
  const c = (product: string) => groupDevices([{ vendorId: 9, productId: 9, product }])[0]!.category;
  expect(["LED Controller", "AURA LED Controller", "ITE RGB Controller"].map(c)).toEqual(["accessory", "accessory", "accessory"]);
  expect(c("Xbox Wireless Controller")).toBe("gamepad"); expect(c("RGB Gaming Keyboard")).toBe("keyboard");
});
import { nearestRate, RateCounter } from "../src/core/measure";
import { guessLayout, keyCodes, TEST_LAYOUTS } from "../src/core/test-layouts";
test("Hz sayacı her hızda doğru, durunca sıfır", () => {
  for (const hz of [125, 1000, 4000, 8000]) { const c = new RateCounter(); let v = 0; const batch = Math.max(1, hz / 1000); for (let t = 0; t < 1500; t += (batch * 1000) / hz) { c.add(t, batch); v = c.now(t); } expect(Math.abs(v - hz) / hz).toBeLessThan(0.01); expect(nearestRate(c.best)).toBe(hz); expect(c.now(2000)).toBe(0); }
});
test("klavye boyutları: tuş sayısı, tekrar yok, satırlar eşit", () => {
  const n = Object.fromEntries(TEST_LAYOUTS.map((l) => [l.id, keyCodes(l.rows).length]));
  expect(n).toEqual({ "60": 60, "65": 66, "68": 67, "75": 81, "85": 83, "87": 86, "98": 99, "104": 103 });
  for (const l of TEST_LAYOUTS) { const c = keyCodes(l.rows); expect(new Set(c).size, l.id).toBe(c.length); const w = l.rows.map((r) => r.reduce<number>((s, k) => s + (typeof k === "number" ? k : k[2] ?? 1), 0)); expect(Math.max(...w) - Math.min(...w), `${l.id} ${w}`).toBeLessThan(0.01); }
  expect(["ATK RS7 Air", "ATK68 RX", "Wraith W65", "MAD68", "60HE", "Wraith W75", "TKL 87"].map(guessLayout)).toEqual(["75", "68", "65", "68", "60", "75", "87"]);
});
