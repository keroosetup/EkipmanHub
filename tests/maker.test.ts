import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { MakerProgram } from "../electron/program";
import { BRANDS } from "../src/shared/brands";
import { groupDevices } from "../src/shared/enumerate";
import { brandRecord, embedOf } from "../src/shared/maker";
import { OFFERED } from "../src/shared/offered";
import { onSite, SITES, siteFor } from "../src/shared/sites";
import { deviceSite } from "../src/state/devices";

/** Daha önce "kendi programı var" diye listeden çıkarılanlar. */
const BACK = ["cherry", "coolkiller", "das-keyboard", "hhkb", "newmen", "realforce", "wobkey", "varmilo", "chilkey", "weikav", "luminkey"];
test("geri gelen her marka listede, kaydı tam, takılınca tanınır ve üretici arayüzü bulunur", () => {
  for (const id of BACK) {
    const brand = OFFERED.find((b) => b.id === id);
    const record = brandRecord(id);
    expect([id, !!brand, record?.apps.length]).toEqual([id, true, record?.apps.length]);
    expect(record!.apps.length).toBeGreaterThan(0);
    const [d] = groupDevices([{ vendorId: 0x9999, productId: 1, manufacturer: "", product: `${brand!.name.split(" / ")[0]} Keyboard`, usagePage: 1, usage: 6, interface: 0 }]);
    expect([id, d!.brandId]).toEqual([id, id]);
    expect(deviceSite(d!, undefined)).not.toBeNull();
  }
  expect(OFFERED).toHaveLength(BRANDS.length);
});
test("sayfa uygulamada, program kendi penceresinde açılır; hepsi güvenli adresli", () => {
  for (const s of SITES) {
    expect(new URL(s.url).protocol).toBe("https:");
    expect(embedOf(s)).toBe(s.download ? "external" : "webview");
    expect(onSite(s, s.url)).toBe(true);
    expect(onSite(s, "https://evil.example/")).toBe(false);
    expect(onSite(s, `https://${new URL(s.url).hostname}.evil.example/`)).toBe(false);
    expect(onSite(s, s.url.replace("https:", "http:"))).toBe(false);
  }
});
test("kurulu program Başlat menüsünden bulunur, kaldırma kısayolu ve silinmiş program sayılmaz", async () => {
  const menu = mkdtempSync(path.join(tmpdir(), "menu-"));
  const link = (name: string, target: string): void => {
    mkdirSync(path.dirname(path.join(menu, name)), { recursive: true });
    writeFileSync(path.join(menu, `${name}.lnk`), target);
  };
  const opened: string[] = [];
  let answer = "";
  const { readFileSync } = await import("node:fs");
  const make = (): MakerProgram => new MakerProgram([menu, "/yok"], { read: (f) => ({ target: readFileSync(f, "utf8") }), exists: (f) => !f.includes("silindi"), open: async (f) => (opened.push(path.basename(f)), answer) });
  const key = siteFor("cherry", "keyboard")!.key;
  expect(make().find(key)).toBeNull();
  expect(await make().start(key)).toBe(false);
  link("CHERRY/Uninstall CHERRY UTILITY", "C:\\c\\unins.exe");
  link("CHERRY UTILITY", "C:\\silindi\\c.exe");
  link("MSI Afterburner", "C:\\m\\a.exe");
  expect(make().find(key)).toBeNull();
  expect(make().find("msi-indir")).toBeNull();
  link("CHERRY/CHERRY UTILITY App", "C:\\c\\utility.exe");
  link("MSI Center", "C:\\m\\c.exe");
  expect(make().find(key)).toBe("CHERRY UTILITY App");
  expect(make().find("msi-indir")).toBe("MSI Center");
  expect(opened).toEqual([]);
  expect(await make().start(key)).toBe(true);
  expect(opened).toEqual(["CHERRY UTILITY App.lnk"]);
  answer = "Erişim engellendi";
  expect(await make().start(key)).toBe(false);
  // Web sayfası olan anahtarla program başlatılamaz.
  expect(await make().start("atk")).toBe(false);
});
