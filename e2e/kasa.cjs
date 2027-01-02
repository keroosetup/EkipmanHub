// Kasa ışıkları: sanal bir fan hub'ıyla ve hiç parça yokken.
const { start } = require("./ortam.cjs");
const page = `
  const U = (l) => l.map((u) => 0x590000 + u), I = (l, s) => ({ usages: U(l), reportSize: s, reportCount: l.length, isConstant: false, isRange: false });
  const R = (id, ...items) => ({ reportId: id, items });
  const hub = { vendorId: 0x1234, productId: 0x5678, productName: "Deneme Fan Hub", opened: false,
    collections: [{ usagePage: 0x59, usage: 1, children: [], featureReports: [R(1, I([3], 16), I([4, 5, 6, 7, 8], 32)), R(5, I([0x55], 8), I([0x61, 0x62], 16), I([0x51, 0x52, 0x53, 0x54], 8)), R(6, I([0x71], 8))] }],
    async open() { this.opened = true; }, async close() { this.opened = false; }, addEventListener() {}, removeEventListener() {},
    async sendFeatureReport(id, d) { (window.__gitti ??= []).push([id, ...d]); },
    async receiveFeatureReport() { const v = new DataView(new ArrayBuffer(23)); v.setUint8(0, 1); v.setUint16(1, 24, true); v.setUint32(15, 7, true); v.setUint32(19, 33000, true); return v; } };
  window.__hub = true;
  Object.defineProperty(navigator, "hid", { configurable: true, value: { getDevices: async () => (window.__hub ? [hub] : []), addEventListener() {}, removeEventListener() {} } });
`;
start({ name: "kasa", products: false, page, storage: { "uph.demo": true } }).then(async (t) => {
  let bad = 0;
  const check = (name, ok, extra = "") => { console.log(ok ? "tamam " : "HATA  ", name, ok ? "" : extra); if (!ok) bad++; };
  const text = () => t.js(`document.querySelector("main").innerText`);
  const press = (s) => t.js(`[...document.querySelectorAll("main button")].find((b) => (b.innerText.trim() || b.title) === ${JSON.stringify(s)})?.click()`);
  const last = () => t.js("JSON.stringify((window.__gitti ?? []).at(-1) ?? null)");
  await t.js(`document.querySelector('header button[title="Kasa ve fanlar"]').click()`);
  await t.wait(600);
  check("hub listede", (await text()).includes("Deneme Fan Hub") && (await text()).includes("24 ışık"), await text());
  check("seçmeden hiçbir şey yazılmadı", (await last()) === "null", await last());
  await press("Sabit renk"); await t.wait(300); await press("#ff2d2d"); await t.wait(300);
  check("renk yazıldı", (await last()) === "[5,1,0,0,23,0,255,45,45,1]", await last());
  await t.shot("/tmp/arka/kasa.png");
  await press("Kendi ışığı"); await t.wait(300);
  check("kendi ışığına döndü", (await last()) === "[6,1]", await last());
  await t.js("window.__hub = false"); t.send([{ vendorId: 1, productId: 2, product: "x", usagePage: 1, usage: 6, path: "a" }]);
  check("hub çıkınca açıklama çıkıyor", await t.until(`document.querySelector("main").innerText.includes("kasa ışığı bulunamadı")`, 6000), await text());
  await t.shot("/tmp/arka/kasayok.png");
  const m = t.messages.filter((x) => !/ERR_|Failed to load/.test(x));
  check("konsolda hata yok", !m.length, m.join(" | "));
  console.log(bad ? "BAŞARISIZ" : "HEPSİ TAMAM");
  process.exit(bad ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
