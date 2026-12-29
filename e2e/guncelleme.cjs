// Gerçek güncelleme yolu: kullanıcıdaki ESKİ sürüm yeni sürümü indirir, yeniden açılınca ESKİ başlatıcı YENİ uygulamayı açar.
// ASAMA=1 eski sürüm, kayıtlar oluşturulur ve güncelleme iner; ASAMA=2 yeniden açılış. YAYIN=<imzalı dosyaların klasörü>
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const electron = require("electron");
const { start, hid } = require("./ortam.cjs");
const release = process.env.YAYIN;
const second = process.env.ASAMA === "2";
const DATA = "/tmp/ekipman-e2e/guncelleme-veri";
const server = http.createServer((q, r) => {
  const file = path.join(release, path.basename(new URL(q.url, "http://x").pathname));
  if (!fs.existsSync(file)) return void r.writeHead(404).end();
  r.writeHead(200, { "content-length": fs.statSync(file).size });
  fs.createReadStream(file).pipe(r);
});
const RAW = [...hid(0x3554, 0xf58a, "VXE R1 Pro Max"), ...hid(0x0c45, 0x8009, "Gaming Keyboard", { usages: [6] })];
const AUDIO = [{ kind: "audiooutput", deviceId: "a", label: "Kulaklık (HyperX Cloud II) (0951:16a4)" }, { kind: "audiooutput", deviceId: "r", label: "Hoparlör (Realtek(R) Audio)" }];
server.listen(0, "127.0.0.1", async () => {
  process.env.EKIPMAN_TEST = `http://127.0.0.1:${server.address().port}/`;
  const problems = [];
  const check = (name, ok, extra = "") => { console.log(ok ? "tamam " : "HATA  ", name, extra); if (!ok) problems.push(name); };
  let relaunched = false;
  electron.app.relaunch = () => { relaunched = true; };
  const quit = electron.app.quit.bind(electron.app);
  electron.app.quit = () => { if (!relaunched) quit(); };
  const t = await start({ name: "guncelleme", raw: RAW, audio: AUDIO, keep: second ? DATA : null, data: DATA });
  const version = () => t.js(`(async () => (await window.uph.updateInfo?.())?.version ?? (await window.uph.invoke("update:info", [])).value.version)()`);
  if (!second) {
    check("eski sürüm açıldı", (await version()).startsWith("1."), await version());
    // Kullanıcının yıllar içinde biriktirdiği kayıtlar: ad, renk, makro, tema, ses ayarı, gizli kart.
    await t.js(`(() => { const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      set("uph.custom", [{ vendorId: 0x0c45, productId: 0x8009, name: "WLMouse Huan63", brandId: "wlmouse", category: "keyboard" }]);
      set("uph.colors", { "13652:62858": "Siyah" }); set("uph.macros", [{ id: "m1", name: "Bomba kur", events: [{ type: "down", key: "4", delayMs: 0 }, { type: "up", key: "4", delayMs: 30 }] }]);
      set("uph.tema", "light"); set("uph.eq", { "audio:0951:16a4": { gains: [0,0,0,0,0,0,0,0,0,0] } }); set("uph.lastcolors", ["#123456"]);
    })()`);
    const banner = await t.until(`document.body.innerText.includes("Yeni Güncelleme mevcut")`, 30000);
    check("yeni sürüm indi ve haber verildi", banner);
    check("dosya diske kondu", fs.readdirSync(path.join(t.data, "guncelleme")).some((f) => /^app-2\..*\.asar$/.test(f)), fs.readdirSync(path.join(t.data, "guncelleme")).join(", "));
    await t.js(`[...document.querySelectorAll("button")].find((b) => b.innerText === "Güncelle").click()`);
    await t.wait(800);
    check("Güncelle düğmesi yeniden başlatıyor", relaunched);
  } else {
    const now = await version();
    check("güncellendi haberi çıktı", await t.until(`document.body.innerText.includes(${JSON.stringify(`EkipmanHub ${now} sürümüne güncellendi.`)})`, 4000));
    check("eski başlatıcı yeni sürümü açtı", now.startsWith("2."), now);
    await t.wait(3000);
    const text = await t.js(`document.querySelector("main").innerText`);
    check("kullanıcının verdiği ad duruyor", text.includes("WLMouse Huan63"));
    check("seçtiği renk duruyor", text.includes("Siyah"));
    check("tema duruyor", (await t.js(`document.documentElement.dataset.theme`)) === "light");
    await t.js(`document.querySelector('button[aria-label="Makrolar"]').click()`);
    await t.wait(300);
    check("makro duruyor", (await t.js(`document.querySelector("main").innerText`)).includes("Bomba kur"));
    check("deneme sayacı silindi", !fs.existsSync(path.join(t.data, "guncelleme", "deneme.json")));
    await t.wait(3500);
    check("en güncel sürüm yazıyor", (await t.js(`window.uph.invoke("update:info", [])`)).value.now.state === "latest");
    await t.shot("/tmp/ekipman-e2e/guncelleme-sonrasi.png");
  }
  check("konsolda hata yok", !t.messages.length, t.messages.join(" | "));
  console.log(problems.length ? "BAŞARISIZ" : "HEPSİ TAMAM");
  t.app.exit(problems.length ? 1 : 0);
});
