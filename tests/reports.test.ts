import { clean } from "../src/shared/clean";
import { groupDevices } from "../src/shared/enumerate";
import { problemReport } from "../src/shared/reports";
import { trouble, troubles } from "../src/state/log";
import { expect, it } from "vitest";

it("kişisel yollar ve seri numaraları temizlenir", () => {
  expect(clean(String.raw`ENOENT 'C:\Users\Kerem Can\AppData\x.json' open`)).not.toMatch(/Kerem|AppData/);
  expect(clean("file:///C:/Users/Kerem/app.js:1:2")).not.toMatch(/Kerem/);
  expect(clean(String.raw`aç: \\?\hid#vid_373b&pid_1#7&2f`)).toBe("aç: [cihaz yolu]");
  expect(clean("SN A1B2C3D4E5F6G7 kerem@ornek.com")).toBe("SN [seri] [e-posta]");
  expect(clean("DPI ayarı okunamadı: 1600")).toBe("DPI ayarı okunamadı: 1600");
});
it("aynı hata tek satırda sayılır, liste büyümez", () => {
  for (let i = 0; i < 5; i++) trouble("Bağlanma X", "yanıt yok", i);
  for (let i = 0; i < 60; i++) trouble("t", `hata ${i}`, 100 + i);
  expect(troubles()).toHaveLength(30);
  trouble("t", "hata 59", 999);
  expect(troubles().at(-1)).toMatchObject({ n: 2, at: 999 });
});
it("sorun raporunun son satırı panelin okuduğu veridir, seri numarası yoktur", () => {
  const devices = groupDevices([{ vendorId: 0x0c45, productId: 0x8009, product: "HUAN63", serialNumber: "GIZLI", usagePage: 1, usage: 6, interface: 0, path: "C:\\x" }]);
  const r = problemReport({ at: 5, version: "1.9.9", store: false, kind: "Ses", text: "ses\ngelmiyor", devices, errors: [{ at: 1, text: "a", n: 3 }], failing: new Set([devices[0]!.id]) });
  const j = JSON.parse(r.split("\n").at(-1)!);
  expect(j).toMatchObject({ ekipmanhub: "sorun", text: "ses\ngelmiyor", errors: [{ n: 3 }] });
  expect(j.devices[0]).toMatchObject({ id: "0c45:8009", error: true });
  expect(r).not.toContain("GIZLI");
});
