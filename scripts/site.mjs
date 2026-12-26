// Sitedeki sürüm yazısını ve Yenilikler bölümünü docs/yenilikler.json dosyasından yeniler. surum.mjs her yayında bunu çağırır.
import { createHash } from "node:crypto"; import { readFileSync, writeFileSync } from "node:fs";
const LIST = "docs/yenilikler.json", PAGE = "docs/index.html", esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export function site(surum, notlar) {
  let list = JSON.parse(readFileSync(LIST, "utf8"));
  if (surum) { const tarih = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }); list = [{ surum, tarih, notlar }, ...list.filter((x) => x.surum !== surum)]; writeFileSync(LIST, `[\n ${list.map((x) => JSON.stringify(x)).join(",\n ")}\n]\n`); }
  const day = (t) => new Date(`${t}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  const items = list.slice(0, 6).map((x) => `<li><h3>${esc(x.surum)}</h3><time datetime="${esc(x.tarih)}">${day(x.tarih)}</time><ul>${x.notlar.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></li>`).join("\n");
  let page = readFileSync(PAGE, "utf8"); const put = (name, text) => { const r = new RegExp(`<!--${name}-->[\\s\\S]*?<!--/${name}-->`, "g"); if (!r.test(page)) throw new Error(`Sitede ${name} yeri yok`); page = page.replace(r, () => `<!--${name}-->${text}<!--/${name}-->`); };
  put("SURUM", `Sürüm ${esc(list[0].surum)}.`); put("YENI", items); put("SHA", createHash("sha256").update(readFileSync("docs/guncelleme/EkipmanHub-Mini-Kurulum.exe")).digest("hex")); writeFileSync(PAGE, page);
}
if (process.argv[1]?.endsWith("site.mjs")) site();
