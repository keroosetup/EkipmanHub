// Her ürün uygulama penceresinde: kart, cihaz sayfası, iki sekme, gömülü sayfa, çıkarma ve yeniden takma.
// LISTE=<birim.json> DIL=tr|en PARCA=0/2 CIKTI=<json> npx electron --no-sandbox e2e/urunler-ekran.cjs
const electron = require("electron");
const fs = require("node:fs");
const { start } = require("./ortam.cjs");
const [part, of] = (process.env.PARCA ?? "0/1").split("/").map(Number);
const lang = process.env.DIL ?? "tr";
const all = JSON.parse(fs.readFileSync(process.env.LISTE, "utf8")).map((u, no) => ({ ...u, no })).filter((u) => u.no % of === part);
const T = lang === "tr" ? { own: "EkipmanHub Ayarları", maker: "Üretici Ayarı", gone: "şu an takılı değil", none: "Program bu bilgisayarda bulunamadı", modes: ["Oyun", "Film", "Müzik"], mic: "Gürültü engelleme", test: "Ses testi" } : { own: "EkipmanHub settings", maker: "Maker's settings", gone: "not plugged in", none: "The app was not found", modes: ["Game", "Film", "Music"], mic: "Noise", test: "Sound test" };
const opened = [];
electron.shell.openExternal = async (url) => void opened.push(url);
electron.app.on("session-created", (s) => s.protocol.handle("https", (r) => new Response(`<!doctype html><title>x</title>${r.url}`, { headers: { "content-type": "text/html" } })));
const h4 = (n) => n.toString(16).padStart(4, "0");
const raw = (u) => [[1, u.tip === "keyboard" ? 6 : 2], ...u.sayfalar].map(([usagePage, usage], i) => ({ vendorId: u.vid, productId: u.pid, product: u.usb, manufacturer: "", serialNumber: "", usagePage, usage, interface: i, path: `\\\\?\\hid#vid_${h4(u.vid)}&pid_${h4(u.pid)}#7&1&0&0000#{x}` }));
const row = (u) => ({ kind: u.tip === "mic" ? "audioinput" : "audiooutput", deviceId: "x", label: `${u.tip === "mic" ? "Mikrofon" : "Kulaklık"} (${u.usb}) (${h4(u.vid)}:${h4(u.pid)})` });
start({ name: `urunler-${lang}-${part}`, lang, products: false, audio: [], storage: { "uph.demo": false, "uph.unknown": true } }).then(async (t) => {
  const sound = (u) => u.tip === "audio" || u.tip === "mic";
  const plug = async (u) => {
    if (u && sound(u)) return t.js(`window.__ses = ${JSON.stringify([row(u)])}; navigator.mediaDevices.dispatchEvent(new Event("devicechange")); 0`);
    if (!u) await t.js(`window.__ses = []; navigator.mediaDevices.dispatchEvent(new Event("devicechange")); 0`);
    const list = u ? raw(u) : [];
    t.send(list);
    t.w.webContents.send("hid:changed", list);
  };
  const until = async (test, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await t.wait(15)) if (await test()) return true; return false; };
  const js = (c) => t.js(c).catch(() => null);
  const main = () => js(`document.querySelector("main").innerText`);
  const views = () => t.w.contentView.children.filter((v) => v.webContents && v.webContents !== t.w.webContents);
  const tab = (name) => js(`(() => { const b = [...document.querySelectorAll("[role=tab]")].find((x) => x.innerText.trim() === ${JSON.stringify(name)}); b?.click(); return !!b; })()`);
  const home = () => js(`document.querySelector("header button").click()`);
  const out = [];
  for (const u of all) {
    if (lang === "en") u.r.ad = u.r.ad.replace("Bilinmeyen cihaz", "Unknown device").replace(/ klavye$/, " keyboard").replace(/ cihaz$/, " device");
    const began = Date.now();
    if (process.env.SURE) console.log("BAŞ", began % 1e6, u.no, u.r.site);
    const marks = [];
    const mark = (n) => marks.push(`${n}:${Date.now() - began}`);
    const r = {};
    const no = (step, ok, got) => { r[step] = ok ? (r[step] ?? "PASS") : `FAIL|${String(got).slice(0, 160)}`; };
    t.messages.length = 0;
    try {
      await plug(u);
      const card = await until(() => js(`document.querySelectorAll("main ul > li.card").length === 1`));
      no("Kart", card && (await main()).includes(u.r.ad), await main());
      await js(`document.querySelector("main ul > li.card button").click()`);
      no("Ekran", (await until(async () => (await js(`document.querySelector("main h1")?.innerText`))?.includes(u.r.ad))) , await main());
      mark("ekran");
      const site = u.r.site ?? "";
      const tabs = await js(`[...document.querySelectorAll("[role=tab]")].map((x) => x.innerText.trim())`);
      no("Sekme", site ? tabs.includes(T.own) && tabs.includes(T.maker) : !tabs.includes(T.maker), tabs);
      if (site) {
        await tab(T.maker);
        if (site.startsWith("webview")) {
          no("Üretici", await until(() => views().length === 1 && views()[0].webContents.getURL().startsWith("https://")), views().length);
          const w = views()[0]?.webContents;
          const at = w?.getURL();
          opened.length = 0;
          await w?.executeJavaScript(`location.href = "https://disarisi.example/x"; 0`).catch(() => 0);
          no("Üretici", (await until(() => opened.length > 0, 3000)) && !w.isDestroyed() && w.getURL() === at, w?.getURL?.());
        } else no("Üretici", await until(async () => (await main())?.includes(T.none)), await main());
        await tab(T.own);
        no("Üretici", await until(() => views().length === 0), "sayfa açık kaldı");
      }
      mark("site");
      const text = (await main()) ?? "";
      if (u.tip === "audio") no("Ayar", T.modes.every((m) => text.includes(m)) && text.includes(T.test), text);
      else if (u.tip === "mic") no("Ayar", text.includes(T.mic), text);
      else no("Ayar", text.length > 40 && text.includes(u.r.ad), text);
      no("Dil", !/undefined|\{\d\}|NaN|\[object/.test(text) && (lang === "tr" || !/[ğşıİ]/.test(text.replaceAll(u.r.ad, ""))), (/.{0,40}[ğşıİ].{0,40}/.exec(text.replaceAll(u.r.ad, "")) ?? [text])[0]);
      mark("metin");
      await plug(null);
      no("Çıkarma", (await until(async () => (await main())?.includes(T.gone))) && views().length === 0, await main());
      await plug(u);
      no("Çıkarma", await until(async () => (await js(`document.querySelector("main h1")?.innerText`))?.includes(u.r.ad)), "yeniden takınca açılmadı");
      await plug(null);
      await until(async () => (await main())?.includes(T.gone));
      const bad = t.messages.filter((m) => !/ERR_|Failed to load|Ses yardımcısı/.test(m));
      no("Konsol", !bad.length, bad.join(" | "));
    } catch (e) { no("Ekran", false, e.stack); }
    await js(`document.querySelectorAll("header button").forEach((b) => { if (/kapat|close/i.test(b.getAttribute("aria-label") ?? "")) b.click(); })`);
    await home();
    await until(() => js(`document.querySelectorAll("main ul > li.card").length === 0 && !!document.querySelector("main h1")`), 3000);
    mark("son");
    if (process.env.SURE) console.log("SÜRE", u.r.site, marks.join(" "));
    out.push({ no: u.no, r });
    if (out.length % 25 === 0) { fs.writeFileSync(process.env.CIKTI, JSON.stringify(out)); console.log(lang, part, out.length, "/", all.length, "hata:", out.filter((x) => Object.values(x.r).some((v) => v.startsWith("FAIL"))).length); }
  }
  fs.writeFileSync(process.env.CIKTI, JSON.stringify(out));
  console.log("BİTTİ", lang, part);
  t.app.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
