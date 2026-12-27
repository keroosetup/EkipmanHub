import { app } from "electron";
import path from "node:path";
import { version as BUILT } from "../package.json";
import { pickApp } from "./secim";
// İndirilmiş, imzası tutan ve bu motora uyan daha yeni bir sürüm varsa o açılır; yoksa kurulu olan.
const hid = () => require("node-hid"), fs = require("original-fs") as typeof import("node:fs");
if (path.basename(app.getPath("userData")) === app.getName()) app.setPath("userData", path.join(app.getPath("appData"), "Universal Peripheral Hub"));
const base = `${process.versions.electron}/${(() => { try { return (require("node-hid/package.json") as { version: string }).version; } catch { return "0"; } })()}`;
const dir = path.join(app.getPath("userData"), "guncelleme"), next = pickApp(fs, dir, BUILT, base); // Store sürümü de aynı yolu kullanır (Store kuralı 10.2.2: işlev değişmediği sürece serbest)
Object.assign(globalThis, { ekipman: { hid, fs, base, dir, version: next?.version ?? BUILT } });
try { require(next ? path.join(next.file, "dist-electron", "main.cjs") : path.join(__dirname, "main.cjs")); }
catch (e) { if (!next) throw e; app.relaunch(); app.exit(0); }
