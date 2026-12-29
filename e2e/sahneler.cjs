// Aynı sahneleri istenen sürümde gezer: her sahnenin resmi ve yazısı kaydedilir. KOK=<proje> DIL=tr|en TEMA=dark|light CIKTI=<klasör>
const fs = require("node:fs");
const path = require("node:path");
const { start, hid } = require("./ortam.cjs");
const lang = process.env.DIL ?? "tr";
const theme = process.env.TEMA ?? "dark";
const out = process.env.CIKTI ?? "/tmp/ekipman-e2e/sahne";
const only = process.env.SAHNE;
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, "../src/shared/data/en.json"), "utf8"));
const T = (text) => (lang === "en" ? (EN[text] ?? text) : text);
const RAW = [...hid(0x0c45, 0x8009, "Gaming Keyboard", { usages: [6] }), ...hid(0x3554, 0xf58a, "VXE R1 Pro Max"), ...hid(0x1915, 0x0747, "2.4G Receiver")];
const AUDIO = [
  { kind: "audiooutput", deviceId: "default", label: "Varsayılan - Hoparlör (Realtek(R) Audio)" },
  { kind: "audiooutput", deviceId: "r", label: "Hoparlör (Realtek(R) Audio)" },
  { kind: "audiooutput", deviceId: "a", label: "Kulaklık (HyperX Cloud II) (0951:16a4)" },
  { kind: "audioinput", deviceId: "am", label: "Mikrofon (HyperX Cloud II) (0951:16a4)" },
  { kind: "audioinput", deviceId: "m", label: "Mikrofon (Blue Yeti) (b58e:9e84)" },
];
const demo = process.env.DEMO === "1";
start({ name: `sahne-${path.basename(out)}`, raw: demo ? [] : RAW, audio: demo ? [] : AUDIO, storage: { "uph.demo": demo, "uph.tema": theme }, lang }).then(async (t) => {
  fs.rmSync(out, { recursive: true, force: true });
  let n = 0;
  const problems = [];
  const snap = async (name) => {
    n++;
    if (only && !name.includes(only)) return;
    await t.js(`document.activeElement?.blur?.()`);
    await t.wait(350);
    const file = path.join(out, `${String(n).padStart(2, "0")}-${name}`);
    await t.shot(`${file}.png`);
    fs.writeFileSync(`${file}.txt`, await t.js(`(document.querySelector("dialog[open]") ?? document.querySelector("main")).innerText`));
  };
  /** Yazısı veya ekran okuyucu adı tutan düğmeye basar. */
  const press = async (text, scope = "document", nth = 0) => {
    const hit = await t.js(`(() => { const all = [...${scope}.querySelectorAll("button, [role=tab], [role=button]")].filter((b) => { const own = b.innerText?.trim(); return own === ${JSON.stringify(text)} || b.getAttribute("aria-label") === ${JSON.stringify(text)} || own?.startsWith(${JSON.stringify(text)}); }); const b = all[${nth}]; if (!b) return false; b.scrollIntoView({ block: "nearest" }); b.click(); return true; })()`);
    if (!hit) problems.push(`Düğme yok: ${text}`);
    await t.wait(150);
    return hit;
  };
  const card = (i) => t.js(`document.querySelectorAll("main ul > li.card")[${i}]?.querySelector("button").click()`);
  const home = () => press("EkipmanHub");
  const tabs = async (name) => {
    const list = await t.js(`[...document.querySelectorAll("[role=tab]")].map((b) => b.innerText)`);
    for (const [i, text] of list.entries()) {
      await t.js(`document.querySelectorAll("[role=tab]")[${i}].click()`);
      await t.wait(250);
      await snap(`${name}-${i + 1}`);
      void text;
    }
  };
  try {
    await t.wait(demo ? 500 : 3500);
    await snap("ev");
    if (demo) {
      const names = ["klavye", "mouse"];
      for (const [i, name] of names.entries()) {
        await home();
        await card(i);
        await t.until(`document.querySelectorAll("[role=tab]").length > 1`);
        await tabs(`demo-${name}`);
      }
      for (const [page, name] of [["Testler", "test"], ["Makrolar", "makro"], ["Markalar", "marka"]]) {
        await press(T(page));
        await t.wait(200);
        if (name === "test") await tabs("test");
        else await snap(name);
      }
      await press("Attack Shark", `document.querySelector("main")`);
      await snap("marka-urunler");
      await t.js(`document.querySelectorAll("[role=tab]")[1]?.click()`);
      await snap("marka-suruculer");
      await press(T("Program ayarları"));
      await snap("menu");
      await press(T("Sorun bildir"));
      await snap("sorun");
    } else {
      const count = await t.js(`document.querySelectorAll("main ul > li.card").length`);
      for (let i = 0; i < count; i++) {
        await home();
        await t.wait(200);
        await t.js(`[...document.querySelectorAll("main ul > li.card")[${i}].querySelectorAll("button")].at(-1).click()`);
        await t.wait(300);
        if (await t.js(`!!document.querySelector("dialog[open]")`)) await snap(`hangi-${i + 1}`);
        await t.js(`document.querySelector("dialog[open]")?.close()`);
        await t.wait(200);
        const search = await t.js(`(() => { const b = document.querySelectorAll("main ul > li.card")[${i}].querySelector("svg.lucide-search")?.closest("button"); b?.click(); return !!b; })()`);
        await t.wait(300);
        if (search) await snap(`takilan-${i + 1}`);
        await t.js(`document.querySelector("dialog[open]")?.close()`);
        await t.wait(200);
        await card(i);
        await t.wait(3500);
        if (await t.js(`document.querySelectorAll("[role=tab]").length > 1`)) await tabs(`cihaz-${i + 1}`);
        else await snap(`cihaz-${i + 1}`);
      }
    }
  } catch (e) {
    problems.push(String(e.stack ?? e));
  }
  console.log(JSON.stringify({ out, problems, messages: t.messages }, null, 1));
  t.app.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
