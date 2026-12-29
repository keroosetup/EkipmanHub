import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { afterEach, expect, test } from "vitest";
import EN from "../src/shared/data/en.json";
import WL from "../src/shared/data/wlmouse-light.json";
import { explain } from "../src/drivers/messages";
import { effectName } from "../src/drivers/light-names";
import { LAMPS } from "../src/drivers/receiver";
import { ATK_EFFECTS } from "../src/drivers/atk";
import { R47_EFFECTS } from "../src/drivers/rampage";
import { dec, pct, tx, useLang } from "../src/shared/i18n";

const english = EN as Record<string, string>;
const TURKISH = /[ğışçöüİŞĞÇÖÜ]/;
afterEach(() => useLang("tr"));

test("her metnin İngilizcesi var, kullanılmayan metin yok, yer tutucular tutuyor", () => {
  expect(execFileSync("node", ["scripts/texts.mjs"], { encoding: "utf8" })).toContain("hepsinin İngilizcesi var");
});
test("İngilizce metinlerde Türkçe harf kalmadı", () => {
  const allowed = new Set(["Türkçe"]);
  expect(Object.values(english).filter((v) => TURKISH.test(v) && !allowed.has(v))).toEqual([]);
});
test("sürücülerden gelen ışık adlarının hepsinin İngilizcesi var", () => {
  const source = readFileSync("src/drivers/light-names.ts", "utf8");
  const names = new Set<string>([...source.matchAll(/: "([^"]+)"/g)].map((m) => m[1] ?? ""));
  for (const list of [LAMPS, ATK_EFFECTS.map((e) => e.name), R47_EFFECTS]) for (const name of list) names.add(name);
  const collect = (x: unknown): void => {
    if (typeof x === "string" && /\p{L}{3}/u.test(x)) names.add(x);
    else if (x && typeof x === "object") Object.values(x).forEach(collect);
  };
  collect(WL);
  const missing = [...names].filter((n) => !(n in english) && (TURKISH.test(n) || /^(Kapal|Sabit|Dalga|Kar|Lazer|Özel|Disko)/.test(n)));
  expect(missing).toEqual([]);
  expect(effectName("RAINBOW_WAVE")).toBe("Gökkuşağı dalgası");
});
test("yüzde ve ondalık dile göre yazılır", () => {
  expect([pct(78), dec(0.5)]).toEqual(["%78", "0,5"]);
  useLang("en");
  expect([pct(78), dec(0.5), tx("{0} marka", 5)]).toEqual(["78%", "0.5", "5 brands"]);
});
test("sürücülerin İngilizce hataları ekrana ham çıkmaz", () => {
  for (const raw of ["Timed out waiting for a reply", "The device was disconnected.", "Failed to open the device.", "DPI must be between 50 and 30000", "NotAllowedError: x", "undefined is not a function", ""]) {
    const shown = explain(new Error(raw));
    expect(shown).not.toContain(raw || "undefined");
    expect(shown).toMatch(/[.!]$/);
    useLang("en");
    expect(TURKISH.test(explain(new Error(raw))), raw).toBe(false);
    useLang("tr");
  }
});
test("ekranda tx() dışında Türkçe yazı yok", () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? walk(`${dir}/${f}`) : f.endsWith(".tsx") ? [`${dir}/${f}`] : []));
  const bad: string[] = [];
  for (const file of walk("src/ui")) {
    const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    for (const [, text] of code.matchAll(/>\s*([^<>{}]*[ğışçöüİŞĞÇÖÜ][^<>{}]*)</g)) if (text?.trim() !== "Türkçe" && !/[;()=]/.test(text ?? "")) bad.push(`${file}: ${text?.trim()}`);
  }
  expect(bad).toEqual([]);
});
