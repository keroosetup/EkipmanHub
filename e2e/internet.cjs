// İnternetsiz ilk açılış, sonra bağlantının gelmesi: ürünler ve fotoğraflar kendiliğinden tamamlanmalı.
const fs = require("node:fs");
const { session } = require("electron");
const { start, hid } = require("./ortam.cjs");
const { raw: shopPage, photo, MODEL } = require("./urunler.cjs");
// BASTA=1: internet baştan var (ilk kurulum).
const early = process.env.BASTA === "1";
let online = early;
const asked = {};
const serve = (request) => {
  const u = new URL(request.url);
  asked[u.hostname] = (asked[u.hostname] ?? 0) + 1;
  if (!online) return Promise.reject(new Error("net::ERR_INTERNET_DISCONNECTED"));
  if (u.pathname.endsWith("/products.json")) return Response.json({ products: u.searchParams.get("page") === "1" ? shopPage(u.hostname) : [] });
  if (u.hostname === "incatech.net" && u.pathname.startsWith("/Kategori/")) return new Response(`<span data-light-src="/assets/images/products/1.jpg" aria-label="${/klavye/.test(u.pathname) ? "IKG-455 Gaming Klavye" : /mouse/.test(u.pathname) ? "IMG-349 Gaming Mouse" : "IGK-X10 Gaming Kulakl&#x131;k"}">`);
  if (u.hostname === "cdn.shopify.com" || u.hostname === "incatech.net") return new Response(fs.readFileSync(photo(u.href)), { headers: { "content-type": "image/jpeg" } });
  if (u.pathname.endsWith("isnet-1.onnx.gz")) return new Response(fs.readFileSync(MODEL));
  return new Response("", { status: 404 });
};
require("electron").app.whenReady().then(() => session.defaultSession.protocol.handle("https", serve));
start({ name: "internet", raw: hid(0x3554, 0xf58a, "VXE R1 Pro Max"), products: false, storage: { "uph.demo": false } }).then(async (t) => {
  const problems = [];
  const check = (name, ok, extra = "") => { console.log(ok ? "tamam " : "HATA  ", name, ok ? "" : JSON.stringify(extra)); if (!ok) problems.push(name); };
  if (early) {
    check("ilk kurulumda fotoğraf geliyor", await t.until(`!!document.querySelector("li.card img")`, 40000), asked);
    await t.wait(9000);
    check("her mağazaya yalnızca bir kez gidildi", Object.entries(asked).filter(([host]) => host !== "cdn.shopify.com").every(([, n]) => n <= 4), asked);
    check("konsolda hata yok", !t.messages.length, t.messages);
    console.log(problems.length ? `BAŞARISIZ: ${problems.join("; ")}` : "HEPSİ TAMAM");
    t.app.exit(problems.length ? 1 : 0);
    return;
  }
  await t.wait(2500);
  const text = await t.js(`document.querySelector("main").innerText`);
  check("internetsiz açılışta cihaz tanınıyor", text.includes("VXE R1 Pro Max"), text);
  check("internetsiz açılışta çizim görünüyor", await t.js(`!!document.querySelector("li.card svg") && !document.querySelector("li.card img")`));
  const shops = Object.keys(asked).length;
  // HyperX ve FIFINE iki listede birden geçer.
  check("bütün mağazalar bir kez denendi", shops > 30 && Object.values(asked).every((n) => n <= 2), asked);
  online = true;
  await t.js(`window.dispatchEvent(new Event("online"))`);
  check("bağlantı gelince fotoğraf kendiliğinden geliyor", await t.until(`!!document.querySelector("li.card img")`, 40000), asked);
  check("konsolda hata yok", !t.messages.filter((m) => !/Mağaza|ERR_/.test(m)).length, t.messages);
  console.log(problems.length ? `BAŞARISIZ: ${problems.join("; ")}` : "HEPSİ TAMAM");
  t.app.exit(problems.length ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
