// Ürün fotoğrafları gerçekten iniyor, arkası siliniyor, saklanıyor ve ikinci açılışta hazır geliyor mu?
const { start, hid } = require("./ortam.cjs");
const fs = require("node:fs"), path = require("node:path");
start({ name: `foto-${path.basename(process.env.KOK ?? "yeni")}`, raw: [...hid(0x3554, 0xf58a, "VXE R1 Pro Max"), ...hid(0x0c45, 0x8009, "Gaming Keyboard", { usages: [6] })], audio: [{ kind: "audiooutput", deviceId: "a", label: "Kulaklık (HyperX Cloud II) (0951:16a4)" }] }).then(async (t) => {
  const t0 = Date.now();
  const count = `document.querySelectorAll("main li.card img").length`;
  const ok = await t.until(`${count} >= 2`, 60000);
  console.log("ilk fotoğraflar", ok, Date.now() - t0, "ms");
  await t.wait(20000);
  await t.shot(`/tmp/ekipman-e2e/foto-${path.basename(process.env.KOK ?? "yeni")}.png`);
  console.log("kart", await t.js(count), "saklanan", fs.readdirSync(path.join(t.data, "urunler", "hazir4")).length);
  t.w.webContents.reload();
  await t.until(`!!document.querySelector("main h1")`);
  console.log("yeniden açılınca hemen", await t.js(count));
  await t.js(`document.querySelector('button[aria-label="Markalar"]').click()`);
  await t.wait(300);
  await t.js(`[...document.querySelectorAll("main li button")].find((b) => b.innerText.startsWith("WLMouse")).click()`);
  await t.wait(25000);
  await t.shot(`/tmp/ekipman-e2e/foto-marka-${path.basename(process.env.KOK ?? "yeni")}.png`);
  console.log("marka", await t.js(`document.querySelectorAll("main img").length`), JSON.stringify(t.messages));
  t.app.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
