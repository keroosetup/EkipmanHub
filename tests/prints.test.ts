import { groupDevices } from "../src/shared/enumerate";
import { liveName, settleBrand } from "../src/shared/identify";
import { answers, printOf, verified } from "../src/shared/prints";
import { wrongReport } from "../src/shared/reports";
import { type RawHid } from "../src/shared/types";
import { allDevices } from "../src/state/devices";
import { describe, expect, it } from "vitest";

const dev = (vendorId: number, productId: number, product: string, release = 0x100, extra: Partial<RawHid>[] = []): RawHid[] =>
  [{ usagePage: 1, usage: 6, interface: 0 }, { usagePage: 0xff13, usage: 1, interface: 3 }, ...extra].map((x) => ({ vendorId, productId, product, release, serialNumber: "", ...x }));
const state = (raw: RawHid[], custom: Parameters<typeof allDevices>[0]["custom"] = []) => allDevices({ raw, audio: [], showDemo: false, custom });

describe("parmak izi", () => {
  it("sıradan bağımsız, ada, sürüme ve bölümlere bağlı", () => {
    const a = dev(0x0c45, 0x8009, "Keyboard"),
      p = printOf(a, "Keyboard");
    expect(printOf([...a].reverse(), "Keyboard")).toBe(p);
    expect(printOf(dev(0x0c45, 0x8009, "Keyboard", 0x101), "Keyboard")).not.toBe(p);
    expect(printOf(dev(0x0c45, 0x8009, "Keyboard", 0x100, [{ usagePage: 0xff68, usage: 0x61, interface: 2 }]), "Keyboard")).not.toBe(p);
  });
  it("genel adlı ortak çip sorulur, adını söyleyen sorulmaz", () => {
    expect(groupDevices(dev(0x0c45, 0x8009, "Gaming Keyboard"))[0]).toMatchObject({ doubt: true, maybe: ["ajazz", "wlmouse"] });
    const h = groupDevices(dev(0x0c45, 0x8009, "HUAN63"))[0]!;
    expect(h.doubt).toBeUndefined();
    expect(h.brandId).toBe("wlmouse");
  });
  it("cevap yalnızca aynı izli cihaza uygulanır", () => {
    const a = dev(0x0c45, 0x8009, "Gaming Keyboard"),
      print = groupDevices(a)[0]!.print,
      custom = [{ vendorId: 0x0c45, productId: 0x8009, name: "WLMouse Huan63", brandId: "wlmouse", category: "keyboard" as const, print }];
    expect(state(a, custom)[0]).toMatchObject({ name: "WLMouse Huan63", brandId: "wlmouse", chosen: true });
    expect(state(a, custom)[0]!.doubt).toBeUndefined();
    expect(state(dev(0x0c45, 0x8009, "Gaming Keyboard", 0x205), custom)[0]).toMatchObject({ doubt: true, brandId: null });
  });
  it("eski kayıt numarayla çalışmaya devam eder", () => {
    expect(answers({ vendorId: 1, productId: 2 }, { vendorId: 1, productId: 2, print: "x" })).toBe(true);
  });
  it("sürücü kullanıcının verdiği adı ezmez, başka markanın sürücüsü bağlanmaz", () => {
    const a = dev(0x258a, 0x010c, "Gaming Keyboard"),
      d = groupDevices(a)[0]!;
    const c = state(a, [{ vendorId: 0x258a, productId: 0x010c, name: "Hawk HK258", brandId: null, category: "keyboard", print: d.print }])[0]!;
    expect(liveName(c, "Royal Kludge RK61")).toBe("Hawk HK258");
    if (d.brandId) expect(c.other).toBe(true);
  });
  it("bağlanınca model okunduysa soru kalkar", () => {
    const d = settleBrand(groupDevices(dev(0x0c45, 0x8009, "Gaming Keyboard"))[0]!, "Ajazz AK820 Pro");
    expect(d.doubt).toBeUndefined();
  });
  it("iki ürün aynı izi bildirdiyse iz kullanılmaz", () => {
    const v = (name: string) => ({ id: "0c45:8009", print: "p", name, brandId: "x", category: "keyboard" as const });
    expect(verified("0c45:8009", "p", [v("A")])?.name).toBe("A");
    expect(verified("0c45:8009", "p", [v("A"), v("B")])).toBeNull();
  });
  it("raporda seri numarası yok", () => {
    const d = groupDevices(dev(0x0c45, 0x8009, "Gaming Keyboard").map((x) => ({ ...x, serialNumber: "GIZLI123", path: "C:\\yol" })))[0]!;
    const r = wrongReport(d, "WLMouse Huan63", d.name, "1.9.6");
    expect(r).toContain("0c45:8009");
    expect(r).not.toMatch(/GIZLI|yol"/);
  });
});
