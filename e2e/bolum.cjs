// Eski ortak bölümdeki sayfa kayıtları kendi bölümüne geçer, başka sitelerinki geçmez. ASAMA=1 eskiyi yazar, ASAMA=2 yeniyi okur.
const { session, BrowserWindow } = require("electron");
const { start, hid } = require("./ortam.cjs");
const first = process.env.ASAMA === "1";
const page = () => new Response("<!doctype html><body>x", { headers: { "content-type": "text/html" } });
start({ name: "bolum", raw: first ? [] : hid(0x3554, 0xf58a, "VXE R1 Pro Max"), keep: !first, storage: { "uph.demo": false } }).then(async (t) => {
  if (first) {
    const s = session.fromPartition("persist:ayar-sayfasi");
    s.protocol.handle("https", page);
    const w = new BrowserWindow({ show: false, webPreferences: { session: s } });
    for (const u of ["https://hub.atk.pro/", "https://baska.example/"]) { await w.loadURL(u); await w.webContents.executeJavaScript(`localStorage.setItem("profil", "kayıtlı"); new Promise((r) => { const q = indexedDB.open("db", 1); q.onupgradeneeded = () => q.result.createObjectStore("a").put(7, "k"); q.onsuccess = () => { q.result.close(); r(1); }; })`); }
    s.flushStorageData(); await t.wait(1500); console.log("yazıldı"); t.app.exit(0); return;
  }
  await t.wait(1200);
  await t.js(`document.querySelector("main ul > li.card button").click()`);
  await t.wait(5500);
  const s = session.fromPartition("persist:ayar-atk"); s.protocol.handle("https", page);
  const w = new BrowserWindow({ show: false, webPreferences: { session: s } });
  const read = async (u) => { await w.loadURL(u); return w.webContents.executeJavaScript(`new Promise((r) => { const q = indexedDB.open("db", 1); q.onupgradeneeded = () => q.result.createObjectStore("a"); q.onsuccess = () => { const g = q.result.transaction("a").objectStore("a").get("k"); g.onsuccess = () => r([localStorage.getItem("profil"), g.result ?? null]); }; })`); };
  console.log("kendi", JSON.stringify(await read("https://hub.atk.pro/")), "başka", JSON.stringify(await read("https://baska.example/")));
  t.app.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
