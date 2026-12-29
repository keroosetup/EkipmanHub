import { groupDevices } from "../src/shared/enumerate";
import { type Product } from "../src/shared/products";
import { otherVersion } from "../src/shared/sites";
import { deviceSite } from "../src/state/devices";
import { expect, test } from "vitest";

const dev = (productId: number, product: string) =>
  groupDevices([
    { vendorId: 0x373b, productId, product, usagePage: 1, usage: 6, interface: 0 },
    { vendorId: 0x373b, productId, product, usagePage: 0xff60, usage: 0x61, interface: 1 },
  ] as Parameters<typeof groupDevices>[0])[0]!;
const url = (d: ReturnType<typeof dev>, pick?: Product) => deviceSite(d, pick)?.url;
const OLD = "https://hub.fgg.com.cn/",
  V2 = "https://v2-hub.fgg.com.cn/#/hub";
test("MAD68 ile MAD68 V2 aynı adla takılsa bile kendi sayfasına gider", () => {
  for (const id of [0x1057, 0x1058, 0x1059, 0x105a, 0x105c, 0x10a7, 0x1053]) expect(url(dev(id, "MAD68")), id.toString(16)).toBe(OLD);
  for (const id of [0x1123, 0x1124, 0x1125, 0x1120, 0x11c2]) expect(url(dev(id, "MAD68")), id.toString(16)).toBe(V2);
  expect(dev(0x105c, "MAD68")).toMatchObject({ name: "MADLIONS MAD68 HE Limited", category: "keyboard", brandId: "fgg-madlions" });
  expect(dev(0x1124, "MAD_HE").name).toBe("MADLIONS MAD68 HE V2 RGB");
});
test("seçilen fotoğraf sayfayı değiştirmez, tanınmayan numara V2 sayfasında kalır, ATK etkilenmez", () => {
  const p = { title: "FGG Madlions MAD68 HE V2", vendor: "FGG", type: "Keyboard", image: "x", handle: "x" } as Product;
  expect(url(dev(0x105c, "MAD68"), p)).toBe(OLD);
  expect(url(dev(0x1fff, "MAD68 V2"))).toBe(V2);
  expect(url(dev(0x1fff, "MAD68"))).toBe(V2);
  expect(dev(0x119a, "ATK68 RX").brandId).toBe("atk");
  expect(otherVersion(deviceSite(dev(0x105c, "MAD68"), undefined)!)?.url).toBe(V2);
  expect(otherVersion(deviceSite(dev(0x1124, "MAD68"), undefined)!)?.url).toBe(OLD);
});
