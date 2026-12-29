// Windows tarafını tek dosyalara toplar: dist-electron/{baslat,main,preload}.cjs
import { build } from "esbuild";
import { rmSync } from "node:fs";

const OUT = "dist-electron";
rmSync(OUT, { recursive: true, force: true });
await build({
  entryPoints: { baslat: "electron/launcher.ts", main: "electron/main.ts", preload: "electron/preload.ts" },
  outdir: OUT,
  outExtension: { ".js": ".cjs" },
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron", "original-fs", "node-hid", "node-hid/package.json"],
  logLevel: "warning",
});
