import { openmouse } from "../src/drivers/openmouse";
import { ghostKey, groupDevices } from "../src/shared/enumerate";
import { liveName } from "../src/shared/identify";
import { matchProduct } from "../src/shared/products";
import { type RawHid } from "../src/shared/types";
import { allDevices, mainDevices, deviceSite } from "../src/state/devices";
import { expect, test } from "vitest";

const r = (vendorId: number, productId: number, product: string, usage: number, at: string, serialNumber = ""): RawHid => ({
  vendorId,
  productId,
  product,
  serialNumber,
  usagePage: 1,
  usage,
  interface: 0,
  path: `\\\\?\\hid#vid_${vendorId.toString(16).padStart(4, "0")}&pid_${productId.toString(16).padStart(4, "0")}#${at}&1a87f3a8&0&0000#{x}`,
});
const shown = (...raw: RawHid[]) => mainDevices(allDevices({ raw, audio: [], showDemo: false, custom: [] }), { sessions: {}, showUnknown: false, picks: {} }).map((d) => d.name);
const G203 = r(0x046d, 0xc092, "G203 LIGHTSYNC Gaming Mouse", 2, "8", "2058"),
  XR = r(0x9999, 1, "XR68 ULTRA", 6, "7");
test("G HUB'ın sanal klavyesi ve mouse'u takılı cihaz gibi görünmez", () => {
  for (const name of ["", "Logitech G HUB Virtual Keyboard", "HID Keyboard Device"])
    for (const at of ["2", "8"]) expect(shown(G203, XR, r(0x046d, 0xc232, name, 6, at), r(0x046d, 0xc231, name, 2, at)).sort()).toEqual(["Logitech G203 LIGHTSYNC Gaming Mouse", "XR68 ULTRA"]);
  expect(shown(G203, r(0x1532, 0x9999, "", 6, "1"))).toEqual(["Logitech G203 LIGHTSYNC Gaming Mouse"]);
  expect(ghostKey(`${0x046d}:${0xc232}`)).toBe(true);
  expect(ghostKey(`${0x046d}:${0xc092}`)).toBe(false);
  expect(ghostKey("jack:x")).toBe(false);
});
test("seri numarasını söylemeyen arayüz ikinci cihaz sayılmaz, iki ayrı aynı model ayrı kalır", () => {
  expect(groupDevices([G203, r(0x046d, 0xc092, "", 6, "8")])).toHaveLength(1);
  expect(groupDevices([G203, { ...G203, serialNumber: "2059" }])).toHaveLength(2);
  expect(shown(r(0x046d, 0xc33f, "G815 Keyboard", 6, "7"))).toHaveLength(1);
});
test("WLMouse Beast X Max, Beast G sanılmaz: ad ve fotoğraf kendi modelinin", () => {
  const shop = ["Beast G Medium", "Beast G Max", "Beast X Max", "Beast X Mini", "Beast X Mini Pro", "Beast X Pro", "Beast X", "Beast Miao", "Sword X"].map((n) => ({
    title: `WLMouse ${n} Wireless Mouse`,
    vendor: "WLmouse",
    type: "Mouse",
    image: "x",
    handle: n,
  }));
  const see = (pid: number, product: string, status?: string) => {
    const d = groupDevices([r(0x36a7, pid, product, 2, "8")])[0]!,
      name = liveName(d, status);
    return [name, matchProduct(shop, { name, brand: "WLMouse", category: "mouse" })?.handle];
  };
  for (const p of ["WLMOUSE BEAST MAX 8K RECEIVER", "", "2.4G Receiver"])
    for (const live of [undefined, "WLmouse Beast Max"]) {
      expect(see(0xa880, p, live)).toEqual(["WLMouse Beast X Max", "Beast X Max"]);
      expect(see(0xa881, p, live)[1]).toBe("Beast X Max");
    }
  expect(see(0xa885, "WLMOUSE BEAST MINI 8K RECEIVER", "WLmouse Beast Mini")).toEqual(["WLMouse Beast X Mini", "Beast X Mini"]);
  expect(see(0xa868, "", "WLmouse Beast Mini Pro")[1]).toBe("Beast X Mini Pro");
  expect(see(0xa870, "", "WLmouse Beast X Pro")[1]).toBe("Beast X Pro");
  expect(see(0xa860, "WLMOUSE BEAST G 8K RECEIVER", "WLmouse Beast G")).toEqual(["WLmouse Beast G", "Beast G Max"]);
  expect(see(0xa883, "", "WLmouse Beast X")[1]).toBe("Beast X");
  expect(see(0xa882, "", "WLmouse Beast Max")).toEqual(["WLMouse Beast X Max", "Beast X Max"]);
});
test("Huan63, AK820 Pro sanılmaz; aynı çipli başka klavye de listedeki modelin adını almaz", async () => {
  const see = (pid: number, product: string) => groupDevices([r(0x0c45, pid, product, 6, "7")])[0]!,
    hid = (d: { vendorId: number; productId: number; name: string }) =>
      [
        { vendorId: d.vendorId, productId: d.productId, productName: d.name, collections: [{ usagePage: 0xff13, usage: 1, inputReports: [], outputReports: [], featureReports: [], children: [] }] },
      ] as unknown as HIDDevice[];
  for (const n of ["HUAN63", "WLMOUSE HUAN63 HE", "Huan 63"]) {
    const d = see(0x8009, n);
    expect(d).toMatchObject({ brandId: "wlmouse", name: n, category: "keyboard" });
    expect(deviceSite(d, undefined)?.key).toBe("wl-huan63");
    expect(await openmouse.open(d, hid(d))).toBeNull();
  }
  const dull = see(0x8009, "USB DEVICE");
  expect(dull).toMatchObject({ brandId: null, name: "AJAZZ / WLMouse klavye" });
  expect(deviceSite(dull, undefined)).toBeNull();
  expect(await openmouse.open(dull, hid(dull))).toBeNull();
  expect(see(0x8009, "AJAZZ AK820 Pro")).toMatchObject({ brandId: "ajazz", name: "AJAZZ AK820 Pro" });
  expect(see(0x80a1, "ZX75 Keyboard")).toMatchObject({ brandId: null, other: true });
  expect(see(0x80a1, "MINI60HE")).toMatchObject({ brandId: "aula" });
});
