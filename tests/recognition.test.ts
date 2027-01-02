import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { ParentSerials, parseTree, type Tree } from "../electron/parent-serial";
import { resolveDriver } from "../src/drivers/registry";
import type { Driver } from "../src/drivers/session";
import { groupDevices } from "../src/shared/enumerate";
import { instanceOf, parentSerial, partFingerprint } from "../src/shared/fingerprint";
import type { RawHid } from "../src/shared/types";
import { adopt, type Records } from "../src/state/adopt";

/* Cihaz tanımanın yedi senaryosu. Yollar Windows'un verdiği biçimdedir. */
const h4 = (n: number): string => n.toString(16).padStart(4, "0");
const hid = (vendorId: number, productId: number, product: string, more: Partial<RawHid> = {}, at = "7&1a87f3a8", mi = 0): RawHid => ({
  vendorId, productId, product, manufacturer: "", serialNumber: "", usagePage: 1, usage: mi ? 6 : 2, interface: mi,
  path: `\\\\?\\hid#vid_${h4(vendorId)}&pid_${h4(productId)}&mi_0${mi}#${at}&0&0000#{4d1e55b2-f16f-11cf-88cb-001111000030}`,
  ...more,
});
const folder = (): string => mkdtempSync(path.join(tmpdir(), "agac-"));
const empty: Records = { picks: {}, colors: {}, photos: {}, kinds: {}, hidden: [], known: [], custom: [] };

test("1. aynı VID/PID, iki marka: ayrı kimlik", () => {
  const all = groupDevices([hid(0x0a12, 0x4007, "Gaming Mouse", { manufacturer: "Aula" }), hid(0x0a12, 0x4007, "Gaming Mouse", { manufacturer: "Ajazz" }, "7&2b")]);
  expect(new Set(all.map((d) => d.id)).size).toBe(2);
  expect(new Set(all.map((d) => d.name)).size).toBe(2);
});
test("2. aynı model, iki seri numarası: ayrı kimlik; ayarın hangisine gideceği kesin olmadığı söylenir", () => {
  const all = groupDevices([hid(0x046d, 0xc092, "G203", { serialNumber: "2058AB" }), hid(0x046d, 0xc092, "G203", { serialNumber: "2059AB" }, "7&2b")]);
  expect(new Set(all.map((d) => d.id)).size).toBe(2);
  expect(all.map((d) => [d.twin, d.bodies])).toEqual([[true, undefined], [true, undefined]]);
});
test("3. aynı model, seri numarası yok: tek kimlik ve ayırt edilemiyor işareti", () => {
  const one = [hid(0x373b, 0x1040, "ATK F1"), hid(0x373b, 0x1040, "ATK F1", {}, "7&1a87f3a8", 1)];
  const two = [hid(0x373b, 0x1040, "ATK F1", {}, "7&2b"), hid(0x373b, 0x1040, "ATK F1", {}, "7&2b", 1)];
  const [d, ...rest] = groupDevices([...one, ...two]);
  expect(rest).toEqual([]);
  expect(d!.bodies).toBe(2);
  expect(d!.id).toBe(groupDevices(one)[0]!.id);
  expect(groupDevices(one)[0]!.bodies).toBeUndefined();
  // Bütün cihazlarına aynı seri numarasını yazan model de ayırt edilemez.
  const same = { serialNumber: "AB12CD34" };
  expect(groupDevices([hid(0x373b, 0x1040, "ATK F1", same), hid(0x373b, 0x1040, "ATK F1", same, "7&2b")]).map((x) => x.bodies)).toEqual([2]);
});
test("4. bileşik cihaz (MI_00 + MI_02): tek giriş, arayüzler içinde ve kendi anahtarıyla", () => {
  const parts = [hid(0x3554, 0xf58a, "VXE R1"), hid(0x3554, 0xf58a, "VXE R1", {}, "7&99", 2)];
  const all = groupDevices(parts);
  expect(all).toHaveLength(1);
  expect(all[0]!.interfaces.map((i) => i.interface)).toEqual([0, 2]);
  expect(all[0]!.bodies).toBeUndefined();
  expect(parts.map(partFingerprint)).toEqual(["3554:f58a:~~vxer1:mi_00", "3554:f58a:~~vxer1:mi_02"]);
});
test("5. ürün adı boş veya genel: marka ve model listeden", () => {
  for (const product of ["", "USB Composite Device"]) expect(groupDevices([hid(0x1038, 0x1824, product)])[0]).toMatchObject({ brandId: "steelseries", name: expect.stringMatching(/rival/i) });
});
test("6. çıkar-tak, başka yuva: aynı kimlik, aynı ad", () => {
  const [a, b] = ["7&1a87f3a8", "9&ffff0001"].map((at) => groupDevices([hid(0x373b, 0x1040, "ATK F1", {}, at)])[0]!);
  expect([b!.id, b!.name]).toEqual([a!.id, a!.name]);
});

const CHILD = "HID\\VID_0A12&PID_4007&MI_00\\7&1A87F3A8&0&0000";
const UP = ["USB\\VID_0A12&PID_4007&MI_00\\6&2F3C&0&0000", "USB\\VID_0A12&PID_4007\\AB12CD34", "USB\\VID_05E3&PID_0608\\HUB00001"];
test("7. seri numarası yalnızca üst düğümde: oradan alınır, alt düğümün yolu kullanılmaz", async () => {
  expect(instanceOf(hid(0x0a12, 0x4007, "").path)).toBe(CHILD);
  expect(parentSerial(CHILD, UP)).toBe("AB12CD34");
  expect(parentSerial(CHILD, [UP[0]!, "USB\\VID_0A12&PID_4007\\5&77&0&2", UP[2]!])).toBe("");
  const dir = folder();
  let asked = 0;
  const tree: Tree = async (ids) => (asked++, new Map(ids.map((id) => [id, UP])));
  const raw = [hid(0x0a12, 0x4007, "Aula F75")];
  const parents = new ParentSerials(dir, tree);
  expect(parents.fill(raw)).toEqual(raw);
  await parents.learn(raw);
  await parents.learn(raw);
  expect(asked).toBe(1);
  const [before, after] = [raw, parents.fill(raw)].map((r) => groupDevices(r)[0]!);
  expect(after!.id).toBe("0a12:4007:AB12CD34");
  // Sonraki açılışta cevap baştan hazırdır.
  expect(new ParentSerials(dir, tree).fill(raw)).toEqual(parents.fill(raw));
  expect(JSON.parse(readFileSync(path.join(dir, "cihaz-agaci.json"), "utf8"))).toEqual({ [CHILD]: "AB12CD34" });
  // Kullanıcının önceki kimlikle yaptığı seçimler kaybolmaz.
  expect(adopt({ ...empty, colors: { [before!.id]: "mavi" } }, [after!])!.colors).toEqual({ [after!.id]: "mavi" });
});
test("cihaz ağacına ulaşılamazsa liste eskisi gibi çalışır", async () => {
  const raw = [hid(0x0a12, 0x4007, "Aula F75")];
  const parents = new ParentSerials(folder(), async () => null);
  await parents.learn(raw);
  expect(parents.fill(raw)).toEqual(raw);
  expect(parseTree(`${CHILD}|${UP.join("|")}\r\nHID\\X\r\n`)).toEqual(new Map([[CHILD, UP], ["HID\\X", []]]));
});
test("aynı numaralı iki marka takılıyken ayar yalnızca adı tutan cihaza gider", async () => {
  const list = ["Keychron K2", "Redragon K552", ""].map((productName) => ({ vendorId: 0x0a12, productId: 0x4007, productName }));
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { hid: { getDevices: async () => list } } });
  const seen: string[][] = [];
  const spy = { open: async (_d: unknown, h: HIDDevice[]) => (seen.push(h.map((x) => x.productName)), null) } as unknown as Driver;
  for (const d of groupDevices([hid(0x0a12, 0x4007, "Keychron K2"), hid(0x0a12, 0x4007, "Redragon K552", {}, "7&2b"), hid(0x0a12, 0x4007, "Başka", {}, "7&3c")])) await resolveDriver(d, [spy]);
  expect(seen.sort((a, b) => a.length - b.length)).toEqual([expect.any(Array), expect.any(Array), ["Keychron K2", "Redragon K552", ""]]);
  expect(seen.slice(0, 2).sort()).toEqual([["Keychron K2", ""], ["Redragon K552", ""]]);
});
