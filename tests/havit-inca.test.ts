import { expect, test } from "vitest";
import { parseCards, SOURCES } from "../electron/products/shop-list";
import { isImage } from "../electron/products/images-from";
import { offers } from "../src/shared/offered";
import { BRANDS } from "../src/shared/brands";
import { cleanShop, SHOPS, unique } from "../src/shared/shops";
import { siteFor } from "../src/shared/sites";

const image = "https://cdn.shopify.com/a.jpg";
const havit = SHOPS.find((s) => s.brand === "Havit")!;
const inca = SHOPS.find((s) => s.brand === "Inca")!;
test.each([
  ["HAVIT Tri-Mode Gaming Mouse with RGB Charging Dock HOUYI-M4 Max V8K", "", "Mouse", "Houyi-M4 Max"],
  ["HAVIT Programmable Gaming Mouse HOUYI - M3C", "", "Mouse", "Houyi-M3C"],
  ["HAVIT Tri-Mode Gaming Mouse HOUY-M2 Pro", "", "Mouse", "Houyi-M2 Pro"],
  ["HAVIT M5 Pro Super Light Tri-Mode Gaming Mouse with RGB Charging Dock", "Gaming Mouse", "Mouse", "Houyi-M5 Pro"],
  ["HAVIT Wireless Mouse HV-MS927GT", "Gaming Mouse", "Mouse", "MS927GT"],
  ["HAVIT Quad-Mode Gaming Mouse MS966SE", "", "Mouse", "MS966SE"],
  ["HAVIT RGB Tri-Mode Gaming Mouse MS969WB x VKS", "Gaming Mouse", "Mouse", "MS969WB"],
  ["HAVIT Tri-Mode Gaming Mouse with RGB Charging Dock MS979WB", "Gaming Mouse", "Mouse", "MS979WB"],
  ["HAVIT StarBlaze-1 Tri-Mode Gaming Mouse with RGB Charging Dock", "Gaming Mouse", "Mouse", "StarBlaze-1"],
  ["HAVIT Contour RGB Backlit Mechanical Keyboard KB922L", "Gaming Keyboard", "Keyboard", "KB922L"],
  ["HAVIT Multi-Function Backlit Keyboard KB501CM", "Gaming Keyboard", "Keyboard", "KB501CM"],
  ["HAVIT RGB Backlit Mechanical Keyboard KB904L HE-TUR", "", "Keyboard", "KB904L HE-TUR"],
  ["HAVIT Tri-Mode Wireless Mechanical Keyboard KB884L Pro-TUR", "Gaming Keyboard", "Keyboard", "KB884L Pro-TUR"],
  ["HAVIT Tri-Mode Wireless Mechanical Keyboard KB912L-TUR", "Gaming Keyboard", "Keyboard", "KB912L-TUR"],
  ["HAVIT Mechanical Keyboard Astralforce-1 RGB", "", "Keyboard", "Astralforce-1"],
  ["HAVIT Gaming Headphones FUXI-H3 Ultra", "Gaming headphones", "Headset", "Fuxi-H3 Ultra"],
  ["HAVIT Open-Back OHS Gaming Headset Fuxi-H8SE", "", "Headset", "Fuxi-H8SE"],
  ["HAVIT Five-Mode Gaming Headphone H2015 Pro", "", "Headset", "H2015 Pro"],
  ["HAVIT Gaming Headphone with Fabric Earmuff H2015d Black", "", "Headset", "H2015D"],
  ["HAVIT Gaming Headphones H2002C+U USB 7.1", "", "Headset", "H2002C+U"],
  ["HAVIT SPACE T1 Active Noise Cancelling Wireless Earbuds TW991 PRO", "TWS Earbuds", "Headset", "TW991 Pro"],
  ["HAVIT Wireless Headphones LIFE 02H", "", "Headset", "LIFE 02H"],
  ["HAVIT Gaming Microphone GK63 Pro", "Gaming Microphone", "Microphone", "GK63 Pro"],
])("Havit: %s", (title, type, kind, model) => {
  expect(cleanShop([{ title, type, vendor: "HAVIT Business", image, handle: "a" }], havit)).toMatchObject([{ vendor: "Havit", type: kind, title: `Havit ${model}` }]);
});
test("Havit: ekipman olmayanlar, takımlar ve yurt dışı dizilimleri alınmaz", () => {
  const list = ["Gaming Mouse Pad HV-MP839|Mouse Pad", "Smart Ring Wearables M7083|Smart Ring", "Gaming Combo KB867CM Mouse Keyboard|Gaming Keyboard", "Wireless Keyboard Mouse KB278GCM|", "Wired  Keyboard KB300CM for Russia|Gaming Keyboard", "Multi-Function Backlit Keyboard KB907L-RU|Gaming Keyboard", "Wireless Speaker with Microphone Partyblast Go|Speaker", "Charging Cable CB706 USB Micro|Cable", "Webcam HV-N5080 4K Pro|"].map((x) => ({ title: `HAVIT ${x.split("|")[0]!}`, type: x.split("|")[1]!, vendor: "HAVIT Business", image, handle: "a" }));
  expect(cleanShop(list, havit)).toEqual([]);
});
const card = (label: string, src: string) => `<span class="cover-img cover-img-primary" data-theme-bg="1" data-dark-src="/assets/images/products/k.png" data-light-src="${src}" style="background-image:url('x');" aria-label="${label}"></span><span class="cover-img cover-img-hover" data-light-src="/assets/images/products/y.png" aria-hidden="true"></span>`;
test("Inca: kategori sayfasından ad, tür ve fotoğraf okunur", () => {
  const html = card("IKG-460IX PRO Gaming Klavye", "/assets/images/products/ikg.png") + card("IBK-272QU Kablosuz Klavye", "/assets/images/products/ibk.png") + card("Kötü", "https://baska.example/x.png");
  const list = unique(cleanShop(parseCards(html, inca.url, "Inca", "Keyboard"), inca));
  expect(list.map((p) => [p.title, p.type, p.image])).toEqual([["Inca IKG-460IX PRO", "Keyboard", "https://incatech.net/assets/images/products/ikg.png"], ["Inca IBK-272QU", "Keyboard", "https://incatech.net/assets/images/products/ibk.png"]]);
  expect(unique(cleanShop(parseCards(card("IGK-X8S Gaming Kulakl&#x131;k", "/assets/images/products/a.png") + card("Weeny Mouse", "/assets/images/products/b.png"), inca.url, "Inca", "Headset"), inca)).map((p) => `${p.type} ${p.title}`)[0]).toBe("Headset Inca IGK-X8S");
  for (const p of list) expect(offers("inca", p)).toBe(true);
});
test("Inca: her kategori indirilir, biri gelmezse eski liste korunur", async () => {
  const { loadShop } = await import("../electron/products/shop-list");
  const source = SOURCES.find((s) => s.file === "1-m-inca.json")!;
  const asked: string[] = [];
  const dir = `${(await import("node:os")).tmpdir()}/inca-${Date.now()}`;
  const got = await loadShop(dir, async (u) => (asked.push(decodeURIComponent(u)), new Response(card(/klavye/.test(u) ? "IKG-455 Gaming Klavye" : /mouse/.test(u) ? "IMG-349 Gaming Mouse" : "IGK-X10 Gaming Kulakl&#x131;k", "/assets/images/products/a.png"))), source, { wait: 0 });
  expect(asked).toEqual(["gamingklavye", "klavye", "gamingmouse", "mouse", "gamingkulaklık", "kulaklık"].map((k) => `https://incatech.net/Kategori/${k}`));
  expect(got.list.map((p) => `${p.type}/${p.title}`)).toEqual(["Keyboard/Inca IKG-455", "Mouse/Inca IMG-349", "Headset/Inca IGK-X10"]);
  const later = await loadShop(dir, async () => new Response("", { status: 503 }), source, { wait: 0, now: Date.now() + 9e8 });
  expect([later.missed, later.list.length]).toEqual([true, 3]);
});
test("Fotoğraf yalnız Inca'nın ürün klasöründen iner; sürücü sayfası bağlı", () => {
  expect([isImage("https://incatech.net/assets/images/products/a.png"), isImage("https://incatech.net/uploads/software/a.zip"), isImage("http://incatech.net/assets/images/products/a.png")]).toEqual([true, false, false]);
  expect(siteFor("inca", "mouse", "Inca IMG-349")).toMatchObject({ url: "https://incatech.net/Yazilim", download: true });
  expect(BRANDS.find((b) => b.id === "havit")?.categories).toContain("mic");
});
