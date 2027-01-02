// Arka plan fotoğrafı: seçme, belirginlik, bozuk dosya, yeniden açılış ve kaldırma. ASAMA=2 ilk denemenin klasörüyle açar.
const { start } = require("./ortam.cjs");
const second = process.env.ASAMA === "2";
start({ name: "arka-plan", keep: second ? true : null, products: false, storage: { "uph.demo": true } }).then(async (t) => {
  let bad = 0;
  const check = (name, ok, extra = "") => { console.log(ok ? "tamam " : "HATA  ", name, ok ? "" : extra); if (!ok) bad++; };
  const on = () => t.js(`document.documentElement.dataset.backdrop === "on"`);
  const menu = () => t.js(`document.querySelector('header [aria-expanded]').click()`);
  const press = (s) => t.js(`[...document.querySelectorAll(".menu-in button")].find((b) => b.innerText.trim() === ${JSON.stringify(s)})?.click()`);
  const choose = (make) => t.js(`(async () => { const i = document.querySelector('.menu-in input[type=file]'); const d = new DataTransfer(); d.items.add(await (${make})()); i.files = d.files; i.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  const PHOTO = `async () => { const c = new OffscreenCanvas(4000, 2500), p = c.getContext("2d"), g = p.createLinearGradient(0, 0, 4000, 2500); g.addColorStop(0, "#ff7a18"); g.addColorStop(.5, "#af002d"); g.addColorStop(1, "#319197"); p.fillStyle = g; p.fillRect(0, 0, 4000, 2500); p.fillStyle = "#fff"; for (let i = 0; i < 60; i++) p.fillRect((i * 677) % 4000, (i * 389) % 2500, 90, 90); return new File([await c.convertToBlob({ type: "image/jpeg" })], "foto.jpg", { type: "image/jpeg" }); }`;
  const strength = () => t.js(`getComputedStyle(document.querySelector(".backdrop")).opacity`);
  if (second) {
    check("yeniden açılınca fotoğraf duruyor", await on());
    check("belirginlik duruyor", (await strength()) === "0.8", await strength());
    await menu(); await t.wait(200); await press("Kaldır");
    check("kaldırılıyor", await t.until(`document.documentElement.dataset.backdrop === undefined`, 3000));
    await t.js("location.reload()"); await t.wait(2500);
    check("kaldırılan geri gelmiyor", !(await on()));
  } else {
    check("başta arka plan yok", !(await on()));
    await menu(); await t.wait(200);
    await choose(PHOTO);
    check("fotoğraf arka plana geldi", await t.until(`document.documentElement.dataset.backdrop === "on"`, 6000));
    check("fotoğraf gerçekten yüklendi ve küçültüldü", (await t.js(`(async () => { const u = getComputedStyle(document.documentElement).getPropertyValue("--backdrop").match(/url\\("(.+)"\\)/)[1]; const i = new Image(); i.src = u; await i.decode(); return i.naturalWidth; })()`)) === 2560);
    await choose(`async () => new File(["bozuk"], "x.png", { type: "image/png" })`);
    check("bozuk dosyada uyarı çıkıyor", await t.until(`document.body.innerText.includes("fotoğraf olarak açılamadı")`, 4000));
    check("bozuk dosya eskisini bozmuyor", await on());
    await t.js(`(() => { const i = document.querySelector('.menu-in input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, 80); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await t.js(`document.querySelector('.menu-in input[type=range]').dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }))`);
    await t.wait(200);
    check("belirginlik değişiyor", (await strength()) === "0.8", await strength());
    await t.wait(300); await t.shot("/tmp/arka/menu.png");
    await menu(); await t.wait(4500); await t.shot("/tmp/arka/ana.png");
    await t.js(`document.querySelector("main ul > li.card button").click()`); await t.wait(900); await t.shot("/tmp/arka/cihaz.png");
    await t.js(`document.documentElement.dataset.theme = "light"`); await t.wait(400); await t.shot("/tmp/arka/acik.png");
  }
  const m = t.messages.filter((x) => !/ERR_|Failed to load/.test(x));
  check("konsolda hata yok", !m.length, m.join(" | "));
  console.log(bad ? "BAŞARISIZ" : "HEPSİ TAMAM");
  await t.wait(500);
  t.app.exit(bad ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
