// Eski sürümde bozuk olan veya kolay bozulabilecek davranışlar: takma-çıkarma, üretici sayfası üstündeki pencereler, çökme, bozuk kayıt, dil değişimi.
const electron = require("electron");
const { start, hid } = require("./ortam.cjs");
const PAGE = `<!doctype html><title>Üretici</title><body style="background:#0a0"><h1>ÜRETİCİ SAYFASI</h1>`;
const VXE = hid(0x3554, 0xf58a, "VXE R1 Pro Max");
const KEYBOARD = hid(0x9999, 0x0001, "Deneme Klavye", { usages: [6] });
const W1 = hid(0x093a, 0x522c, "Wraith W1", { usages: [2] });
const old = !!process.env.KOK?.endsWith("/uph");
const garbage = Object.fromEntries(["custom", "kinds", "picks", "colors", "hidden", "known", "photos", "profiles", "macros", "eq", "gate", "auto", "modlar", "hatalar", "fotosuz", "lastcolors", "tema", "pil"].map((k, i) => [`uph.${k}`, [null, 5, "x", { a: { b: 1 } }, [null, 3, { name: 5 }]][i % 5]]));
start({ name: "davranis", raw: [...VXE, ...KEYBOARD], audio: [{ kind: "audiooutput", deviceId: "a", label: "Kulaklık (HyperX Cloud II) (0951:16a4)" }], storage: process.env.BOZUK ? garbage : {} }).then(async (t) => {
  const problems = [];
  const check = (name, ok, extra = "") => { console.log(ok ? "tamam " : "HATA  ", name, ok ? "" : extra); if (!ok) problems.push(name); };
  for (const key of ["atk", "wraith-mouse"]) electron.session.fromPartition(`persist:ayar-${key}`).protocol.handle("https", () => new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } }));
  const text = () => t.js(`document.body.innerText`);
  const has = (s, ms) => t.until(`document.body.innerText.includes(${JSON.stringify(s)})`, ms);
  const press = (s) => t.js(`(() => { const b = [...(document.querySelector("dialog[open]") ?? document).querySelectorAll("button")].find((x) => x.innerText.trim() === ${JSON.stringify(s)} || x.getAttribute("aria-label") === ${JSON.stringify(s)}); b?.click(); return !!b; })()`);
  const card = (s) => t.js(`(() => { const c = [...document.querySelectorAll("main ul > li.card")].find((x) => x.innerText.includes(${JSON.stringify(s)})); c?.querySelector("button").click(); return !!c; })()`);
  const view = () => t.w.contentView.children.at(-1);
  /** Üretici sayfası pencerenin görünen alanında mı? */
  const covers = () => { const v = view(); if (!v?.webContents || !v.getVisible?.()) return false; const b = v.getBounds(); return b.height > 0 && b.width > 0 && b.x >= 0; };
  await t.wait(1500);
  if (process.env.BOZUK) {
    check("bozuk kayıtla açıldı", (await text()).includes("Hangi cihazı ayarlamak istiyorsun?"));
    check("cihazlar görünüyor", (await text()).includes("VXE R1 Pro Max"));
    for (const p of ["Testler", "Makrolar", "Markalar", "Program ayarları"]) { await press(p); await t.wait(250); check(`${p} açılıyor`, !(await text()).includes("Ekranda bir sorun oldu")); }
  } else {
    // Takma ve çıkarma
    check("iki cihaz ve kulaklık görünüyor", (await t.js(`document.querySelectorAll("li.card").length`)) >= 2, await text());
    await card("Deneme Klavye");
    check("cihaz sayfası açıldı", await has("Yeniden oku", 6000));
    check("sürücüsüz cihazda Windows ayarları bölümü var", await has("Işık modları ve tuş hassasiyeti", 8000), await text());
    t.send(VXE);
    check("çıkarınca söylüyor", await has("Bu klavye şu an takılı değil.", 5000), await text());
    t.send([...VXE, ...KEYBOARD]);
    check("takınca sayfa kendiliğinden geri geliyor", await has("Yeniden oku", 6000), await text());

    // Üretici sayfası ve üstündeki pencereler
    await press("EkipmanHub");
    await t.wait(300);
    await card("VXE R1 Pro Max");
    check("üretici sayfası açıldı", await has("Sayfayı yenile", 9000), await text());
    await t.wait(1800);
    check("sayfa pencerenin üstünde", covers(), JSON.stringify(view()?.getBounds?.()));
    const size = view().getBounds();
    await press("Program ayarları");
    await t.wait(300);
    check("ayarlar menüsü açılınca sayfa çekiliyor", !covers());
    if (!old) check("sayfanın boyu değişmiyor", view().getBounds().height === size.height && view().getBounds().width === size.width);
    await press("Sorun bildir");
    await t.wait(400);
    check("pencere açıkken sayfa üstünü örtmüyor", (await t.js(`!!document.querySelector("dialog[open]")`)) && !covers());
    await press("Raporu kopyala");
    await t.wait(200);
    await press("Kapat");
    await t.wait(300);
    check("pencere kapanınca sayfa geri geliyor", covers());
    check("haber sayfanın altında kalmıyor", await t.js(`(() => { const n = [...document.querySelectorAll("[role=status]")].find((x) => /kopyala/i.test(x.innerText)); if (!n) return false; const r = n.getBoundingClientRect(); return r.top < 140; })()`));
    await press("EkipmanHub Ayarları");
    await t.wait(800);
    check("kendi sayfasına dönülüyor", !(await text()).includes("Sayfayı yenile"));

    // Ayarı yalnızca üreticisinin sayfasında olan cihazda uygulamanın sekmesi "okunuyor" yazısında kalmaz
    await press("EkipmanHub");
    t.send([...VXE, ...KEYBOARD, ...W1]);
    await t.until(`[...document.querySelectorAll("main ul > li.card")].some((x) => x.innerText.includes("Wraith W1"))`, 6000);
    await card("Wraith W1");
    check("Wraith W1'de üreticinin sayfası açıldı", await has("Sayfayı yenile", 9000), await text());
    await press("EkipmanHub Ayarları");
    check("Wraith W1'de genel ayarlar da var", await has("DPI, Hz ve sensör", 6000), await text());
    t.send([...VXE, ...KEYBOARD]);

    // Yazı yazarken tuş testi karışmasın
    await press("Testler");
    await t.wait(200);
    await t.js(`[...document.querySelectorAll("[role=tab]")][2].click()`);
    await press("Program ayarları");
    await t.wait(150);
    await press("Sorun bildir");
    await t.wait(300);
    const blocked = await t.js(`(() => { const e = new KeyboardEvent("keydown", { code: "KeyA", key: "a", bubbles: true, cancelable: true }); document.querySelector("textarea").dispatchEvent(e); return e.defaultPrevented; })()`);
    check("tuş testi açıkken rapora yazı yazılabiliyor", !blocked);
    await press("Kapat");

    // Ekran çökerse kendine gelir
    t.w.webContents.forcefullyCrashRenderer();
    await t.wait(500);
    check("ekran çökünce kendiliğinden yeniden açılıyor", await t.until(`document.body.innerText.includes("Hangi cihazı ayarlamak istiyorsun?")`, 15000));
    t.messages.length = 0;

    // Dil değişimi
    await press("Program ayarları");
    await t.wait(200);
    await t.js(`(() => { const s = document.querySelector("header select"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "en"); s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    check("dil seçince ekran İngilizce açılıyor", await has("Which device do you want to set up?", 12000), await text());
  }
  check("konsolda hata yok", !t.messages.length, t.messages.join(" | "));
  console.log(problems.length ? `BAŞARISIZ: ${problems.join("; ")}` : "HEPSİ TAMAM");
  t.app.exit(problems.length ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
