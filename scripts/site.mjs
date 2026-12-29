// Sitedeki sürüm yazısını ve Yenilikler bölümünü docs/yenilikler.json dosyasından yeniler. release.mjs her yayında bunu çağırır.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const LIST = "docs/yenilikler.json";
const PAGE = "docs/index.html";
const SETUP = "docs/guncelleme/EkipmanHub-Mini-Kurulum.exe";
const SHOWN = 6;
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ENTITIES[c]);
const longDate = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

/** surum ve notlar verilirse listenin başına eklenir; verilmezse yalnızca sayfa yenilenir. */
export function site(surum, notlar) {
  let list = JSON.parse(readFileSync(LIST, "utf8"));
  if (surum) {
    const tarih = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
    list = [{ surum, tarih, notlar }, ...list.filter((x) => x.surum !== surum)];
    writeFileSync(LIST, `[\n ${list.map((x) => JSON.stringify(x)).join(",\n ")}\n]\n`);
  }
  const items = list.slice(0, SHOWN).map((x) => {
    const notes = x.notlar.map((n) => `<li>${escape(n)}</li>`).join("");
    return `<li><h3>${escape(x.surum)}</h3><time datetime="${escape(x.tarih)}">${longDate(x.tarih)}</time><ul>${notes}</ul></li>`;
  });
  let page = readFileSync(PAGE, "utf8");
  const put = (name, text) => {
    const place = new RegExp(`<!--${name}-->[\\s\\S]*?<!--/${name}-->`, "g");
    if (!place.test(page)) throw new Error(`Sitede ${name} yeri yok`);
    page = page.replace(place, () => `<!--${name}-->${text}<!--/${name}-->`);
  };
  put("SURUM", `Sürüm ${escape(list[0].surum)}.`);
  put("YENI", items.join("\n"));
  put("SHA", createHash("sha256").update(readFileSync(SETUP)).digest("hex"));
  writeFileSync(PAGE, page);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) site();
