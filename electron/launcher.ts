import { app } from "electron";
import path from "node:path";
import { version as BUILT } from "../package.json";
import { DATA_FOLDER, type Host } from "./host";
import { pickApp } from "./update/pick-app";

/*
 * Programın girişi. İndirilmiş, imzası tutan ve bu motora uyan daha yeni bir sürüm varsa onu açar; yoksa kurulu olanı.
 * Store sürümü de aynı yolu kullanır (Store kuralı 10.2.2: işlev değişmediği sürece serbest).
 * DİKKAT: Bu dosya kullanıcıdaki kurulumla gelir ve güncellenmez; main.cjs ile aradaki anlaşma (host.ts) değiştirilemez.
 */
if (path.basename(app.getPath("userData")) === app.getName()) app.setPath("userData", path.join(app.getPath("appData"), DATA_FOLDER));

function hidVersion(): string {
  try {
    return (require("node-hid/package.json") as { version: string }).version;
  } catch {
    return "0";
  }
}
const fs = require("original-fs") as Host["fs"];
const base = `${process.versions.electron}/${hidVersion()}`;
const dir = path.join(app.getPath("userData"), "guncelleme");
const next = pickApp(fs, dir, { version: BUILT, base });
globalThis.ekipman = { hid: () => require("node-hid") as ReturnType<Host["hid"]>, fs, base, dir, version: next?.version ?? BUILT };

const MAIN = "main.cjs";
try {
  require(next ? path.join(next.file, "dist-electron", MAIN) : path.join(__dirname, MAIN));
} catch (e) {
  // İnen sürüm açılamadı: deneme sayacı ikiye ulaşınca kurulu sürüme dönülür.
  if (!next) throw e;
  app.relaunch();
  app.exit(0);
}
