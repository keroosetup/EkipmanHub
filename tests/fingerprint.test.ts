import { expect, test } from "vitest";
import { audioDevices, JACK_ID } from "../src/shared/audio-devices";
import { displayName } from "../src/shared/display-name";
import { groupDevices, listedIds } from "../src/shared/enumerate";
import { deviceFingerprint, isFingerprint, readInstance, realSerial } from "../src/shared/fingerprint";
import type { RawHid } from "../src/shared/types";
import { adopt, tidy, type Records } from "../src/state/adopt";
import { allDevices, pickOf } from "../src/state/devices";

/** Cihazın bir arayüzü; port, Windows'un her takışta değiştirdiği geçici örnek kimliğidir. */
const part = (vendorId: number, productId: number, product: string, more: Partial<RawHid> = {}, port = "7&1a87f3a8"): RawHid => ({
  vendorId,
  productId,
  product,
  usagePage: 1,
  usage: 2,
  interface: 0,
  path: `\\\\?\\hid#vid_${vendorId.toString(16).padStart(4, "0")}&pid_${productId.toString(16).padStart(4, "0")}&mi_00#${port}&0&0000#{4d1e55b2}`,
  ...more,
});
const ids = (raw: RawHid[]): string[] => groupDevices(raw).map((d) => d.id);
const empty: Records = { picks: {}, colors: {}, photos: {}, kinds: {}, hidden: [], known: [], custom: [] };

test("aynı cihaz çıkar-tak: başka yuvada da aynı kimlik ve aynı ad", () => {
  for (const serialNumber of ["", "2058AB"]) {
    const [a, b] = ["7&1a87f3a8", "9&ffff0001"].map((port) => groupDevices([part(0x373b, 0x1040, "ATK F1", { serialNumber, manufacturer: "ATK" }, port)])[0]!);
    expect(a!.id).toBe(b!.id);
    expect(a!.name).toBe(b!.name);
    expect(isFingerprint(a!.id)).toBe(true);
  }
});
test("aynı model iki cihaz: seri numaralarıyla ayrı kimlik", () => {
  const [a, b] = ids([part(0x046d, 0xc092, "G203", { serialNumber: "2058AB" }), part(0x046d, 0xc092, "G203", { serialNumber: "2059AB" })]);
  expect(b).toBeDefined();
  expect(a).not.toBe(b);
});
test("aynı numarayı kullanan iki marka ayrı kimlik, ayrı ad ve ayrı marka alır; seçimleri karışmaz", () => {
  const raw = [part(0x0a12, 0x4007, "Keychron K2 Keyboard", { usage: 6 }), part(0x0a12, 0x4007, "Redragon K552 Keyboard", { usage: 6 })];
  const s = { raw, audio: [], showDemo: false, custom: [] };
  const [a, b] = allDevices(s);
  expect([a!.brandId, b!.brandId].sort()).toEqual(["keychron", "redragon"]);
  expect(a!.id).not.toBe(b!.id);
  const pick = { title: "Keychron K2", vendor: "Keychron", type: "Keyboard", image: "x", handle: "k2" };
  expect(pickOf({ picks: { [a!.id]: pick } }, a!)).toBe(pick);
  expect(pickOf({ picks: { [a!.id]: pick } }, b!)).toBeUndefined();
  // Ürün adı aynı, üretici ayrı.
  expect(new Set(ids([part(0x0a12, 0x4007, "Gaming Keyboard", { manufacturer: "Aula" }), part(0x0a12, 0x4007, "Gaming Keyboard", { manufacturer: "Ajazz" })])).size).toBe(2);
});
test("bileşik cihaz tek giriştir, arayüzleri içinde durur", () => {
  for (const serialNumber of ["", "SN0042"]) {
    const raw = [
      part(0x3554, 0xf58a, "", { interface: 2, usagePage: 0xff02 }),
      part(0x3554, 0xf58a, "VXE R1 Pro Max", { serialNumber }),
      part(0x3554, 0xf58a, "VXE R1 Pro Max", { serialNumber, interface: 1, usage: 6 }),
    ];
    const all = groupDevices(raw);
    expect(all).toHaveLength(1);
    expect(all[0]!.interfaces.map((i) => i.interface)).toEqual([2, 0, 1]);
    // Windows arayüzleri hangi sırayla verirse versin sonuç aynıdır.
    expect(ids([...raw].reverse())).toEqual(ids(raw));
  }
});
test("ürün adı boş olan cihazın marka ve modeli listeden gelir", () => {
  let checked = 0;
  for (const [key, [brandId, , model]] of listedIds()) {
    const [vendorId, productId] = key.split(":").map((h) => parseInt(h, 16)) as [number, number];
    if (!brandId || !model) continue;
    for (const product of ["", "USB Composite Device"]) {
      const [d] = groupDevices([part(vendorId, productId, product)]);
      // Numarayı birden çok marka kullanıyorsa tahmin edilmez, adaylar gösterilir.
      if (!d || d.maybe || d.brandId === "fgg-madlions") continue; // MADLIONS adı kendi tablosundan gelir
      checked++;
      expect([key, d.brandId]).toEqual([key, brandId]);
      expect(d.name).not.toMatch(/composite|bilinmeyen/i);
    }
  }
  expect(checked).toBeGreaterThan(100);
});
test("cihaz yolu: USB, HID, FTDIBUS ve Bluetooth; geçici kimlik seri numarası sayılmaz", () => {
  expect(readInstance("USB\\VID_0A12&PID_4007\\ABC12345")).toEqual({ bus: "USB", vendorId: 0x0a12, productId: 0x4007, serial: "ABC12345" });
  expect(readInstance("USB\\VID_0A12&PID_4007\\6&2F3C&0&2")).toEqual({ bus: "USB", vendorId: 0x0a12, productId: 0x4007 });
  expect(readInstance("HID\\VID_373B&PID_1040&MI_01&COL02\\8&1&0&0001")).toEqual({ bus: "HID", vendorId: 0x373b, productId: 0x1040, interface: 1 });
  expect(readInstance("FTDIBUS\\VID_0403+PID_6001+A50285BI\\0000")).toEqual({ bus: "FTDIBUS", vendorId: 0x0403, productId: 0x6001, serial: "A50285BI" });
  const mac = "\\\\?\\hid#{00001812-0000-1000-8000-00805f9b34fb}_dev_vid&02046d_pid&b034_rev&0011_e1b2c3d4e5f6&col01#9&2c&0&0000#{4d}";
  expect(readInstance(mac)).toMatchObject({ vendorId: 0x046d, productId: 0xb034, serial: "e1b2c3d4e5f6" });
  expect(readInstance("bozuk")).toBeNull();
  for (const fake of ["", "0", "000000", "0123456789", "123456789ABCDEF", "Default string", "7&1a&0&2"]) expect([fake, realSerial(fake)]).toEqual([fake, ""]);
  expect(deviceFingerprint({ vendorId: 0x0a12, productId: 0x4007, path: "USB\\VID_0A12&PID_4007\\6&2F3C&0&2", manufacturer: "Aula", product: "F75" })).toBe("0a12:4007:~aula~f75");
});
test("görünen ad: marka bir kez yazılır, çip üreticisi marka sanılmaz", () => {
  expect(displayName({ manufacturer: "Varmilo", product: "VA87M" })).toBe("Varmilo VA87M");
  expect(displayName({ manufacturer: "Varmilo", product: "Varmilo VA87M", interface: 1 })).toBe("Varmilo VA87M [Interface 1]");
  expect(displayName({ manufacturer: "Compx", product: "VXE R1 Pro" })).toBe("VXE R1 Pro");
  expect(displayName({ manufacturer: "SINO WEALTH", product: "Gaming KB" })).toBe("Gaming KB");
});
test("kulaklık HID listesinden de ses listesinden de gelse aynı kimliği taşır", () => {
  const rows = ["Kulaklık (HyperX Cloud II Chat) (0951:16a4)", "Hoparlör (HyperX Cloud II) (0951:16a4)"].map((label) => ({ kind: "audiooutput", label, deviceId: label }));
  const audio = audioDevices(rows);
  expect(audio).toHaveLength(1);
  expect(audioDevices([...rows].reverse())[0]!.id).toBe(audio[0]!.id);
  const all = allDevices({ raw: [part(0x0951, 0x16a4, "HyperX Cloud II", { usagePage: 0x0c, usage: 1 })], audio, showDemo: false, custom: [] });
  expect(all.map((d) => d.id)).toEqual([audio[0]!.id]);
});
test("eski sürümün kayıtları tek sahibine geçer, sahibi belirsizse kimseye verilmez", () => {
  const known = { key: `${0x0a12}:${0x4007}`, name: "K2", category: "keyboard" as const, brandId: null, last: 5 };
  const old: Records = { ...empty, picks: { [known.key]: "seçim" }, colors: { [known.key]: "mavi" }, hidden: ["0a12:4007:"], known: [known], custom: [{ vendorId: 0x0a12, productId: 0x4007, name: "K2", brandId: "keychron", category: "keyboard" }] };
  const [one, two] = groupDevices([part(0x0a12, 0x4007, "Keychron K2"), part(0x0a12, 0x4007, "Redragon K552")]);
  const now = adopt(old, [one!])!;
  expect(now).toMatchObject({ picks: { [one!.id]: "seçim" }, colors: { [one!.id]: "mavi" }, hidden: [one!.id], known: [{ key: one!.id, name: "K2" }], custom: [{ print: one!.print }] });
  expect(Object.keys(now.picks)).toHaveLength(1);
  expect(adopt(now, [one!, two!])).toBeNull();
  expect(adopt(old, [one!, two!])).toBeNull();
});
test("açılışta geçersiz kayıtlar silinir, takılı olmayan gerçek cihaz kalır", () => {
  const k = (key: string, last = 1) => ({ key, name: "X", category: "mouse" as const, brandId: null, last });
  const good = "0a12:4007:~aula~f75";
  const r = tidy({ ...empty, picks: { "0a12:4007:7&1a&0&2": 1, bozuk: 1, "0:1": "jack", [good]: 2 }, hidden: [good, good, "1133:49713"], known: [k(good, 1), k(good, 9), k("046d:c231:~~"), k("2385:5796"), k("jack:h13")] });
  expect(r.picks).toEqual({ [JACK_ID]: "jack", [good]: 2 });
  expect(r.hidden).toEqual([good]);
  expect(r.known.map((x) => [x.key, x.last])).toEqual([[good, 9], ["2385:5796", 1], ["jack:h13", 1]]);
});
