import { JACK_ID } from "../src/shared/audio-devices";
import { groupDevices } from "../src/shared/enumerate";
import { type Device } from "../src/shared/types";
import { remember } from "../src/state/known";
import { expect, test } from "vitest";

test("takılan cihaz bir kez kaydedilir, çıkarılınca listede kalır, adı güncellenir", () => {
  const d = groupDevices([{ vendorId: 0x373b, productId: 1, product: "ATK RS7", usagePage: 1, usage: 6 }])[0]!,
    H = 36e5;
  const a = remember([], [{ device: d, name: "ATK RS7" }], H * 9);
  expect(a).toHaveLength(1);
  expect(remember(a, [{ device: d, name: "ATK RS7" }], H * 9 + 5)).toBe(a);
  expect(remember(a, [], H * 20)).toBe(a);
  const b = remember(a, [{ device: d, name: "ATK RS7 Air" }], H * 9 + 9);
  expect(b).toHaveLength(1);
  expect(b[0]!.name).toBe("ATK RS7 Air");
  expect(remember(b, [{ device: d, name: "ATK RS7 Air" }], H * 20)[0]!.last).toBe(H * 20);
  const p = (handle: string) => ({ title: handle, vendor: "FIFINE", type: "Headset", image: "x", handle }),
    jack = { ...d, id: JACK_ID, category: "audio", vendorId: 0, productId: 1 } as Device;
  expect(
    remember(
      [],
      [
        { device: jack, name: "3,5 mm" },
        { device: { ...d, demo: true }, name: "demo" },
        { device: { ...d, category: "accessory" }, name: "x" },
      ],
      1,
    ),
  ).toHaveLength(0);
  expect(remember(remember([], [{ device: jack, name: "H13", pick: p("h13") }], 1), [{ device: jack, name: "Cloud", pick: p("cloud") }], 2).map((k) => k.key)).toEqual(["jack:h13", "jack:cloud"]);
});
