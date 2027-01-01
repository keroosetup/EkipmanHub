import { expect, test } from "vitest";
import { pickSession } from "../src/drivers/openmouse";
import { groupDevices } from "../src/shared/enumerate";
import { deviceSite } from "../src/state/devices";
import type { RawHid } from "../src/shared/types";

const see = (vendorId: number, productId: number, product: string, usage = 2) => groupDevices([{ vendorId, productId, product, manufacturer: "", usagePage: 1, usage, path: `\\\\?\\HID#VID_${vendorId.toString(16)}&PID_${productId.toString(16)}#7&1` } as RawHid])[0]!;
test.each(["W1", "Incott W1", "Wraith W1", "W1 8K"])("kabloyla takılan W1 (%s) Wraith'tir, ayarı Wraith'in sayfasında açılır", (product) => {
  const d = see(0x093a, 0x622c, product);
  expect([d.name, d.brandId, d.category]).toEqual(["Wraith W1", "wraith", "mouse"]);
  expect(deviceSite(d, undefined)?.url).toBe("https://www.w1.software/");
  expect(pickSession([{ vendorId: 0x093a, productId: 0x622c, productName: product, collections: [] } as unknown as HIDDevice], "mouse")).toBeNull();
});
test("gerçek Incott mouse'ları Incott kalır", () => {
  for (const [pid, name] of [[0x622c, "Incott G23"], [0x622c, "G23 V2"], [0x522c, "incott 8K wireless mouse"], [0x622c, ""]] as const) expect(see(0x093a, pid, name).brandId, name).toBe("incott");
  expect(see(0x1234, 5, "W1").brandId).toBeNull();
});
test("XVX M67 markasıyla görünür; M67 ile başlayan başka ürün ona sayılmaz", () => {
  expect([see(0x36b0, 0x3067, "M67", 6)].map((d) => [d.name, d.brandId, d.category])).toEqual([["XVX M67", "xvx", "keyboard"]]);
  expect(see(0x36b0, 0x3067, "M67 Ultra", 6).brandId).not.toBe("xvx");
});
