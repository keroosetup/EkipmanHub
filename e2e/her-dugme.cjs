// Her ekrandaki her düğmeye basar, her kutuyu ve çubuğu oynatır; çökme, konsol hatası ve çevrilmemiş yazı arar.
// DIL=tr|en TEMA=dark|light KIP=demo|cihaz
const fs = require("node:fs");
const path = require("node:path");
const electron = require("electron");
const { start, hid } = require("./ortam.cjs");
const lang = process.env.DIL ?? "tr";
const theme = process.env.TEMA ?? "dark";
const demo = (process.env.KIP ?? "demo") === "demo";
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, "../src/shared/data/en.json"), "utf8"));
const opened = [];
// Dosya pencereleri ve dış bağlantılar gerçek açılmaz.
const files = `/tmp/ekipman-e2e/dosya-${lang}-${theme}-${demo}`;
fs.mkdirSync(files, { recursive: true });
let saved = 0;
electron.dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: path.join(files, `${saved++}-${path.basename(o.defaultPath)}`) });
electron.dialog.showOpenDialog = async () => {
  const profile = fs.readdirSync(files).find((f) => f.endsWith(".json") && fs.readFileSync(path.join(files, f), "utf8").includes("uph-profile"));
  return profile ? { canceled: false, filePaths: [path.join(files, profile)] } : { canceled: true, filePaths: [] };
};
electron.shell.openExternal = async (url) => void opened.push(url);
const AUDIO = [
  { kind: "audiooutput", deviceId: "default", label: "Varsayılan - Hoparlör (Realtek(R) Audio)" },
  { kind: "audiooutput", deviceId: "r", label: "Hoparlör (Realtek(R) Audio)" },
  { kind: "audiooutput", deviceId: "a", label: "Kulaklık (HyperX Cloud II) (0951:16a4)" },
  { kind: "audioinput", deviceId: "am", label: "Mikrofon (HyperX Cloud II) (0951:16a4)" },
  { kind: "audioinput", deviceId: "m", label: "Mikrofon (Blue Yeti) (b58e:9e84)" },
];
const RAW = [...hid(0x0c45, 0x8009, "Gaming Keyboard", { usages: [6] }), ...hid(0x9999, 0x0001, "Oyuncu Mouse", { usages: [2] }), ...hid(0x1915, 0x0747, "2.4G Receiver")];
const storage = { "uph.tema": theme, "uph.demo": demo, "uph.unknown": !demo };
start({ name: `dugme-${lang}-${theme}-${demo}`, raw: demo ? [] : RAW, audio: AUDIO, storage, lang }).then(async (t) => {
  const problems = [];
  let clicked = 0;
  /** Ekrandaki etkin denetimler. Klavye haritasından yalnızca birkaç tuş denenir. */
  const FIND = `(() => {
    const root = document.querySelector("dialog[open]") ?? document;
    const all = [...root.querySelectorAll("button, select, input, textarea, [role=button]")].filter((e) => !e.disabled && e.offsetParent !== null);
    const keys = all.filter((e) => e.classList.contains("key"));
    const skip = new Set(keys.filter((_, i) => ![0, 17, 30].includes(i)));
    return all.filter((e) => !skip.has(e) && !e.closest("[data-atla]"));
  })()`;
  const label = (i) => t.js(`(() => { const e = ${FIND}[${i}]; return e ? (e.getAttribute("aria-label") || e.innerText || e.type || e.tagName).slice(0, 50) : null; })()`);
  const health = async (where) => {
    const bad = await t.js(`document.body.innerText.includes(${JSON.stringify(lang === "en" ? EN["Ekranda bir sorun oldu"] : "Ekranda bir sorun oldu")}) || !document.querySelector("header")`);
    if (bad) problems.push(`ÇÖKTÜ: ${where}`);
    while (t.messages.length) problems.push(`${where}: ${t.messages.shift()}`);
    const raw = await t.js(`(() => { const out = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const s = walk.currentNode.nodeValue.trim(); if (s) out.push(s); } for (const e of document.querySelectorAll("[aria-label],[title],[placeholder]")) for (const a of ["aria-label", "title", "placeholder"]) if (e.getAttribute(a)) out.push(e.getAttribute(a)); return out; })()`);
    for (const s of raw) {
      if (/undefined|NaN|\[object|\{\d\}/.test(s)) problems.push(`BOZUK YAZI (${where}): ${s.slice(0, 90)}`);
      if (lang === "en" && s in EN && EN[s] !== s && !/^(Mouse|Test)$/.test(s)) untranslated.add(s);
      if (lang === "en" && /[ğışİŞĞ]/.test(s) && !/Kulaklık \(|Hoparlör \(|Mikrofon \(|Varsayılan|Türkçe|Oyuncu Mouse|ekipmanhub"/.test(s)) untranslated.add(s.slice(0, 80));
    }
  };
  const untranslated = new Set();
  const act = (i) => t.js(`(async () => {
    const e = ${FIND}[${i}]; if (!e) return false;
    e.scrollIntoView({ block: "center" });
    const set = (value) => { const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement : e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(e, value); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    if (e instanceof HTMLSelectElement) { if (e.querySelector('option[value="tr"]')) return true; const options = [...e.options].filter((o) => !o.disabled); const next = options[(e.selectedIndex + 1) % options.length]; if (next) set(next.value); }
    else if (e.type === "range") { set(String(Number(e.min) + (Number(e.max) - Number(e.min)) * 0.6)); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); }
    else if (e.type === "color") set("#1e90ff");
    else if (e.type === "file") return true;
    else if (e.type === "number") set("120");
    else if (e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && e.type !== "checkbox" && e.type !== "radio")) set("deneme 5");
    else { e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1 })); e.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 })); e.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); if (e.isConnected) e.click(); }
    return true;
  })()`);
  const reset = () => t.js(`(() => { document.querySelector("dialog[open]")?.close(); document.exitPointerLock?.(); window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); })()`);
  /** go: ekrana götüren iş. Her denetimden sonra ekrana baştan gelinir. */
  const visit = async (name, go) => {
    await reset();
    await go();
    await t.wait(350);
    await health(name);
    const count = await t.js(`${FIND}.length`);
    for (let i = 0; i < count; i++) {
      const text = await label(i);
      if (text === null) continue;
      const where = `${name} › ${text.replace(/\n/g, " ")}`;
      if (!(await act(i))) continue;
      clicked++;
      await t.wait(140);
      await health(where);
      if (await t.js(`!!document.querySelector("dialog[open]")`)) {
        const inner = await t.js(`${FIND}.length`);
        for (let k = 0; k < Math.min(inner, 14); k++) {
          const own = await label(k);
          if (own === null || /^(Kapat|Close)$/.test(own)) continue;
          await act(k).catch(() => undefined);
          clicked++;
          await t.wait(120);
          await health(`${where} › ${own}`);
          if (!(await t.js(`!!document.querySelector("dialog[open]")`))) break;
        }
      }
      for (const w of electron.BrowserWindow.getAllWindows()) if (w !== t.w) w.destroy();
      await reset();
      await go();
      await t.wait(110);
    }
    console.log(`${name}: ${count} denetim`);
  };
  const T = (text) => (lang === "en" ? (EN[text] ?? text) : text);
  const byLabel = (text) => t.js(`(() => { const b = [...document.querySelectorAll("header button")].find((x) => x.getAttribute("aria-label") === ${JSON.stringify(text)} || x.innerText.trim() === ${JSON.stringify(text)}); b?.click(); return !!b; })()`);
  const home = async () => { await byLabel("EkipmanHub"); await t.wait(80); };
  const card = (i) => async () => { await home(); await t.js(`document.querySelectorAll("main ul > li.card")[${i}]?.querySelector("button").click()`); await t.wait(120); await t.until(`!document.querySelector(".turning")`, 9000); };
  const tab = (go, n) => async () => { await go(); await t.js(`document.querySelectorAll("main [role=tab]")[${n}]?.click()`); };
  const allTabs = async (name, go) => {
    await reset();
    await go();
    await t.wait(400);
    const n = await t.js(`document.querySelectorAll("main [role=tab]").length`);
    if (!n) return visit(name, go);
    for (let i = 0; i < n; i++) await visit(`${name} ${i + 1}`, tab(go, i));
  };
  try {
    await t.wait(1500);
    await visit("ana sayfa", home);
    const cards = await t.js(`document.querySelectorAll("main ul > li.card").length`);
    for (let i = 0; i < cards; i++) await allTabs(`kart ${i + 1}`, card(i));
    if (demo) {
      await allTabs("testler", () => byLabel(T("Testler")));
      await visit("makrolar", () => byLabel(T("Makrolar")));
      const catalog = async () => { await home(); await byLabel(T("Markalar")); await t.wait(100); };
      await visit("markalar", async () => { await catalog(); await t.js(`document.querySelectorAll("main ul.grid > li").forEach((l, i) => { if (![0, 5, 40, 90].includes(i)) l.dataset.atla = "1"; })`); });
      await allTabs("marka sayfası", async () => { await catalog(); await t.js(`[...document.querySelectorAll("main li button")].find((b) => b.innerText.startsWith("Attack Shark"))?.click()`); });
      await visit("ayarlar menüsü", async () => { await home(); await t.js(`(() => { const b = [...document.querySelectorAll("header button")].find((x) => x.getAttribute("aria-label") === ${JSON.stringify(T("Program ayarları"))}); if (b.getAttribute("aria-expanded") !== "true") b.click(); for (const e of document.querySelectorAll("header button")) if (!e.closest(".menu-in")) e.dataset.atla = "1"; })()`); });
    }
  } catch (e) {
    problems.push(`SENARYO: ${e.stack}`);
  }
  await t.wait(500);
  const log = JSON.parse((await t.js(`localStorage.getItem("uph.hatalar")`)) ?? "[]");
  console.log(JSON.stringify({ clicked, problems: [...new Set(problems)], untranslated: [...untranslated], log: log.map((x) => x.text), saved: fs.readdirSync(files).length, opened: [...new Set(opened)] }, null, 1));
  t.app.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
