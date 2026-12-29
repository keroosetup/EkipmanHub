import { pickApp } from "../electron/update/pick-app";
import { sha256 } from "../electron/update/release";
import { checkStore, StoreUpdater, askStore } from "../electron/update/store";
import { Updater } from "../electron/update/updater";
import { newer } from "../src/shared/release";
import { generateKeyPairSync, sign } from "node:crypto";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";

const { publicKey, privateKey } = generateKeyPairSync("ed25519"),
  key = publicKey.export({ format: "der", type: "spki" }).toString("base64"),
  other = generateKeyPairSync("ed25519").privateKey;
const app = Buffer.from("yeni uygulama"),
  gz = gzipSync(app),
  setup = Buffer.from("MZ");
const signed = (version: string, change = {}, k = privateKey) => {
  const d = Buffer.from(
    JSON.stringify({
      version,
      base: "45/3",
      notes: ["n"],
      inner: sha256(app),
      app: { file: "a.gz", sha256: sha256(gz), size: gz.length },
      setup: { file: "s.exe", sha256: sha256(setup), size: setup.length },
      ...change,
    }),
  );
  return JSON.stringify({ data: d.toString("base64"), sig: sign(null, d, k).toString("base64") });
};
const run = (manifest: string, file: Buffer = gz) => {
  const dir = mkdtempSync(path.join(tmpdir(), "g-"));
  return {
    dir,
    u: new Updater({
      dir,
      version: "1.1.0",
      base: "45/3",
      home: "x/",
      key,
      files: fs.promises,
      get: async (url) => new Response(url.includes("surum") ? manifest : new Uint8Array(url.endsWith("exe") ? setup : file)),
      say: () => {},
    }),
  };
};
test("sürüm karşılaştırma", () => {
  expect([newer("1.10.0", "1.9.9"), newer("1.1.0", "1.1.0"), newer("1.0.9", "1.1.0"), newer("2.0.0", "1.9.9")]).toEqual([true, false, false, true]);
});
test("yeni sürüm iner, sonraki açılışta seçilir, iki kez açılamazsa eskiye dönülür", async () => {
  const { dir, u } = run(signed("1.2.0"));
  expect(await u.check()).toMatchObject({ state: "ready", version: "1.2.0" });
  expect(pickApp(fs, dir, { version: "1.1.0", base: "45/3" }, key)).toMatchObject({ version: "1.2.0" });
  expect(pickApp(fs, dir, { version: "1.1.0", base: "45/3" }, key)).not.toBeNull();
  expect(pickApp(fs, dir, { version: "1.1.0", base: "45/3" }, key)).toBeNull();
  fs.rmSync(path.join(dir, "deneme.json"));
  expect(pickApp(fs, dir, { version: "1.1.0", base: "46/3" }, key)).toBeNull();
  expect(pickApp(fs, dir, { version: "1.1.0", base: "45/3" }, key)).not.toBeNull();
  fs.writeFileSync(path.join(dir, "app-1.2.0.asar"), "kurcalanmis");
  expect(pickApp(fs, dir, { version: "1.1.0", base: "45/3" }, key)).toBeNull();
  expect(pickApp(fs, dir, { version: "1.2.0", base: "45/3" }, key)).toBeNull();
  expect(fs.existsSync(path.join(dir, "app-1.2.0.asar"))).toBe(false);
});
test("sahte imza, bozuk dosya ve eski sürüm kurulmaz", async () => {
  expect(await run(signed("9.0.0", {}, other)).u.check()).toEqual({ state: "error" });
  expect(await run(signed("9.0.0"), Buffer.alloc(gz.length)).u.check()).toEqual({ state: "error" });
  expect(await run("<html>").u.check()).toEqual({ state: "error" });
  expect(await run(signed("9.0.0", { app: { file: "../../x", sha256: sha256(gz), size: 5 } })).u.check()).toEqual({ state: "error" });
  expect(await run(signed("1.1.0")).u.check()).toEqual({ state: "latest" });
  const m = run(signed("1.2.0", { base: "46/3" }));
  expect(await m.u.check()).toMatchObject({ state: "setup" });
  expect(fs.readFileSync((await m.u.setup())!).toString()).toBe("MZ");
});
test("Store sürümü: yalnızca Store'da onaylanan yeni sürümü haber verir, dosya indirmez", async () => {
  const seen: string[] = [],
    get =
      (body: string, status = 200) =>
      async (u: string) => {
        seen.push(u);
        return new Response(body, { status });
      };
  expect(await checkStore("1.5.1", get('{"version":"1.6.0"}'))).toEqual({ state: "store", version: "1.6.0" });
  expect(await checkStore("1.5.1", get('{"version":"1.2.1"}'))).toEqual({ state: "latest" });
  for (const bad of [get("bozuk"), get('{"version":"../x"}'), get("{}", 404), get("null")]) expect(await checkStore("1.5.1", bad)).toEqual({ state: "error" });
  expect(seen.every((u) => /\/store\.json\?t=\d+$/.test(u))).toBe(true);
});

test("Store sürümü uygulamanın içinden güncellenir, yardımcı çalışmazsa Store açılır", async () => {
  const make = (look: string, install = "tamam", id: string | null = "7") => {
    const log: string[] = [],
      u = new StoreUpdater({
        version: "1.5.2",
        get: async () => new Response('{"version":"1.6.0"}'),
        window: () => id,
        open: async () => {
          log.push("store açıldı");
        },
        say: (s) => log.push(s.state + (s.percent ?? "")),
        ask: async (a, options) => {
          log.push(a.join(" "));
          if (a[0] === "bak") return look as "var";
          options?.onPercent?.(40);
          return install as "tamam";
        },
      });
    return { u, log };
  };
  const ok = make("var");
  expect(await ok.u.check()).toEqual({ state: "store", version: "1.6.0" });
  await ok.u.apply();
  expect(ok.log).toEqual(["bak", "store", "loading0", "kur 7", "loading40", "latest"]);
  const no = make("var", "vazgecti");
  await no.u.check();
  await no.u.apply();
  expect(no.log.at(-1)).toBe("store");
  expect(no.u.state.state).toBe("store");
  const bad = make("hata", "hata");
  expect((await bad.u.check()).state).toBe("store");
  await bad.u.apply();
  expect(bad.log.at(-1)).toBe("store açıldı");
  const none = make("yok");
  expect(await none.u.check()).toEqual({ state: "latest" });
  await none.u.apply();
  expect(none.log).not.toContain("kur 7");
  const parts: number[] = [];
  expect(await askStore("/bin/sh", ["-c", "printf 'yuzde 3\\r\\nyuz'; sleep 0.1; printf 'de 80\\r\\ntamam\\r\\n'"], { onPercent: (n) => parts.push(n) })).toBe("tamam");
  expect(parts).toEqual([3, 80]);
  expect(await askStore("/yok/magaza.exe", ["bak"])).toBe("hata");
  expect(await askStore("/bin/sleep", ["9"], { limit: 100 })).toBe("hata");
});
test("haber verilmiş kurulum sürümü, yarım saatlik denetimde ve internet kesilince kaybolmaz", async () => {
  const seen: string[] = [];
  let body = signed("1.2.0", { base: "46/3" }),
    down = false;
  const dir = mkdtempSync(path.join(tmpdir(), "g-"));
  const u = new Updater({
    dir,
    version: "1.1.0",
    base: "45/3",
    home: "x/",
    key,
    files: fs.promises,
    get: async (url) => {
      if (down) throw new Error("ağ yok");
      return new Response(url.endsWith("exe") ? new Uint8Array(setup) : body);
    },
    say: (s) => {
      seen.push(s.state);
    },
  });
  await u.check();
  expect(u.state.state).toBe("setup");
  seen.length = 0;
  await u.check();
  down = true;
  await u.check();
  expect(u.state.state).toBe("setup");
  expect(seen).toEqual([]);
  down = false;
  const job = u.setup();
  expect((await u.check()).state).not.toBe("checking");
  expect(await u.setup()).toBeNull();
  expect(await job).toBeTruthy();
  expect(u.state.state).toBe("setup");
});
