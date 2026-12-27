import { generateKeyPairSync, sign } from "node:crypto"; import fs from "node:fs"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import path from "node:path"; import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { sha } from "../electron/release"; import { pickApp } from "../electron/secim"; import { createUpdater } from "../electron/update"; import { newer } from "../src/core/release";
const { publicKey, privateKey } = generateKeyPairSync("ed25519"), key = publicKey.export({ format: "der", type: "spki" }).toString("base64"), other = generateKeyPairSync("ed25519").privateKey;
const app = Buffer.from("yeni uygulama"), gz = gzipSync(app), setup = Buffer.from("MZ");
const signed = (version: string, change = {}, k = privateKey) => { const d = Buffer.from(JSON.stringify({ version, base: "45/3", notes: ["n"], inner: sha(app), app: { file: "a.gz", sha256: sha(gz), size: gz.length }, setup: { file: "s.exe", sha256: sha(setup), size: setup.length }, ...change })); return JSON.stringify({ data: d.toString("base64"), sig: sign(null, d, k).toString("base64") }); };
const run = (manifest: string, file: Buffer = gz) => { const dir = mkdtempSync(path.join(tmpdir(), "g-")); return { dir, u: createUpdater({ dir, version: "1.1.0", base: "45/3", home: "x/", key, files: fs.promises, get: async (url) => new Response(url.includes("surum") ? manifest : new Uint8Array(url.endsWith("exe") ? setup : file)), say: () => {} }) }; };
test("sürüm karşılaştırma", () => { expect([newer("1.10.0", "1.9.9"), newer("1.1.0", "1.1.0"), newer("1.0.9", "1.1.0"), newer("2.0.0", "1.9.9")]).toEqual([true, false, false, true]); });
test("yeni sürüm iner, sonraki açılışta seçilir, iki kez açılamazsa eskiye dönülür", async () => {
  const { dir, u } = run(signed("1.2.0")); expect(await u.check()).toMatchObject({ state: "ready", version: "1.2.0" });
  expect(pickApp(fs, dir, "1.1.0", "45/3", key)).toMatchObject({ version: "1.2.0" }); expect(pickApp(fs, dir, "1.1.0", "45/3", key)).not.toBeNull(); expect(pickApp(fs, dir, "1.1.0", "45/3", key)).toBeNull();
  fs.rmSync(path.join(dir, "deneme.json")); expect(pickApp(fs, dir, "1.1.0", "46/3", key)).toBeNull(); expect(pickApp(fs, dir, "1.1.0", "45/3", key)).not.toBeNull();
  fs.writeFileSync(path.join(dir, "app-1.2.0.asar"), "kurcalanmis"); expect(pickApp(fs, dir, "1.1.0", "45/3", key)).toBeNull();
  expect(pickApp(fs, dir, "1.2.0", "45/3", key)).toBeNull(); expect(fs.existsSync(path.join(dir, "app-1.2.0.asar"))).toBe(false);
});
test("sahte imza, bozuk dosya ve eski sürüm kurulmaz", async () => {
  expect(await run(signed("9.0.0", {}, other)).u.check()).toEqual({ state: "error" }); expect(await run(signed("9.0.0"), Buffer.alloc(gz.length)).u.check()).toEqual({ state: "error" }); expect(await run("<html>").u.check()).toEqual({ state: "error" });
  expect(await run(signed("9.0.0", { app: { file: "../../x", sha256: sha(gz), size: 5 } })).u.check()).toEqual({ state: "error" }); expect(await run(signed("1.1.0")).u.check()).toEqual({ state: "latest" });
  const m = run(signed("1.2.0", { base: "46/3" })); expect(await m.u.check()).toMatchObject({ state: "setup" }); expect(fs.readFileSync((await m.u.setup())!).toString()).toBe("MZ");
});
test("Store sürümü: yalnızca Store'da onaylanan yeni sürümü haber verir, dosya indirmez", async () => {
  const { checkStore } = await import("../electron/update"), seen: string[] = [], get = (body: string, status = 200) => async (u: string) => { seen.push(u); return new Response(body, { status }); };
  expect(await checkStore("1.5.1", get('{"version":"1.6.0"}'))).toEqual({ state: "store", version: "1.6.0" }); expect(await checkStore("1.5.1", get('{"version":"1.2.1"}'))).toEqual({ state: "latest" });
  for (const bad of [get("bozuk"), get('{"version":"../x"}'), get("{}", 404), get("null")]) expect(await checkStore("1.5.1", bad)).toEqual({ state: "error" }); expect(seen.every((u) => /\/store\.json\?t=\d+$/.test(u))).toBe(true);
});
