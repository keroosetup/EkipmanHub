// Eldeki bütün örnek fotoğraflar bir marka sayfasında işlenir; sonuçlar iki sürümde karşılaştırılabilsin diye saklanan dosyaların özeti yazılır.
const { start } = require("./ortam.cjs");
const fs = require("node:fs"), path = require("node:path"), { createHash } = require("node:crypto");
const name = path.basename(process.env.KOK ?? "yeni");
start({ name: `foto-hepsi-${name}`, lang: "tr" }).then(async (t) => {
  // 12 fotoğrafı da kullanan tek marka: Wraith'in listesi diskten değiştirilir.
  await t.js(`document.querySelector('button[aria-label="Markalar"]').click()`);
  await t.wait(500);
  const brands = await t.js(`[...document.querySelectorAll("main li button:not(:disabled) b")].map((b) => b.innerText)`);
  const seen = {};
  for (const b of brands) {
    await t.js(`[...document.querySelectorAll("main li button")].find((x) => x.querySelector("b")?.innerText === ${JSON.stringify(b)}).click()`);
    const total = await t.js(`document.querySelectorAll("main ul.grid > li").length`);
    let last = -1, same = 0;
    for (let i = 0; i < 90 && same < 12; i++) {
      await t.wait(1000);
      const waiting = await t.js(`[...document.querySelectorAll("main ul.grid > li")].filter((l) => l.innerText.includes("Fotoğraf yükleniyor")).length`);
      const done = await t.js(`document.querySelectorAll("main ul.grid > li img").length`);
      same = done === last ? same + 1 : 0;
      last = done;
      if (!waiting && same > 3) break;
    }
    seen[b] = `${last}/${total}`;
    await t.js(`[...document.querySelectorAll("main button")].find((x) => x.innerText === "Tüm markalar").click()`);
    await t.wait(200);
  }
  await t.wait(60000);
  const dir = path.join(t.data, "urunler", "hazir4");
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  const out = Object.fromEntries(files.map((f) => [f, createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex").slice(0, 12)]));
  fs.writeFileSync(`/tmp/ekipman-e2e/foto-hepsi-${name}.json`, JSON.stringify({ seen, out, messages: t.messages }, null, 1));
  t.app.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
