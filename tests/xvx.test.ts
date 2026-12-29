import { groupDevices } from "../src/shared/enumerate";
import { OFFERED, offers } from "../src/shared/offered";
import { cleanShop, SHOPS } from "../src/shared/shops";
import { deviceSite } from "../src/state/devices";
import { expect, test } from "vitest";

test("XVX: yalnızca uygulamada ayarlanan popüler klavyeler listede", () => {
  expect(OFFERED.find((b) => b.id === "xvx")?.categories).toEqual(["keyboard"]);
  const p = (title: string, type = "Keyboard") => ({ title, vendor: "XVX", type, image: "x", handle: title }),
    shop = SHOPS.find((s) => s.brand === "XVX")!;
  const list = cleanShop(
    [
      p("XVX M67 JadeStone Spider Web Tri-Mode RGB Mechanical Keyboard"),
      p("XVX L75 Air Low-Profile VIA Wireless RGB Mechanical Keyboard"),
      p("XVX C67 AcriCat Themed Wireless Acrylic Mechanical Keyboard"),
      p("XVX MU68 FujiWave Mechanical Keyboard"),
      p("XVX M98 Wireless Mechanical Keyboard"),
      p("XVX M61 Pro Wireless Mechanical Keyboard"),
      p("XVX HE68 Magnetic Keyboard"),
      p("XVX Trooper63 HE Magnetic Keyboard"),
      p("XVX M61 60% Mechanical Keyboard"),
      p("XVX M87 Pro Tri-Mode Mechanical Keyboard"),
      p("XVX K75 Pro Mechanical Keyboard"),
      p("XVX G705 Wireless Mouse", "Mouse"),
      p("XVX Forged Carbon-Look Cherry Profile PC Keycap Set", "Keycap"),
    ],
    shop,
  ).filter((x) => offers("xvx", x));
  expect(list.map((x) => x.title.split(" ")[1])).toEqual(["M67", "L75", "C67", "MU68", "M98", "M61", "HE68", "Trooper63"]);
  expect(list[5]!.title).toContain("Pro");
  const site = (product: string) => deviceSite(groupDevices([{ vendorId: 0x9999, productId: 1, product, usagePage: 1, usage: 6, interface: 0 }])[0]!, undefined)?.key;
  expect(["XVX M67", "XVX M98", "XVX M61 Pro", "XVX HE68", "XVX M61"].map(site)).toEqual(["via", "xvx-m98", "xvx-m61pro", "xvx-he68", "xvx-indir"]);
});
