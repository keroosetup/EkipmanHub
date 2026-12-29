const { app, BrowserWindow, shell } = require("electron"), fs = require("fs");
Object.defineProperty(process, "windowsStore", { value: true }); Object.defineProperty(process, "resourcesPath", { value: "/tmp/res" });
app.setPath("userData", "/tmp/uphmag"); shell.openExternal = async (u) => console.log("ACILDI", u);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait = (n) => new Promise((r) => setTimeout(r, n));
app.whenReady().then(async () => { let w; while (!(w = BrowserWindow.getAllWindows()[0])) await wait(50); console.log("PENCERE", w.getNativeWindowHandle().length);
  w.getNativeWindowHandle=()=>{const b=Buffer.alloc(8);b.writeBigInt64LE(123456n);return b};const js = (c) => w.webContents.executeJavaScript(c), shot = async (n) => fs.writeFileSync(`/tmp/shotm/${n}.png`, (await w.webContents.capturePage()).toPNG());
  await wait(8000);await js(`[...document.querySelectorAll("header button")].at(-1).click()`);await wait(400);await js(`[...document.querySelectorAll("button")].find(b=>b.textContent==="Türkçe")?.click()`);await wait(400);await js(`[...document.querySelectorAll("header button")].length`);await js(`document.querySelector("[aria-label=\\"Program ayarları\\"]").click()`); await js(`[...document.querySelectorAll("header button")].at(-1).click()`); await wait(600); await shot("1");
  const menu = () => js(`document.querySelector("header .absolute, .absolute.right-0")?.innerText.split("\\n").slice(-6).join(" | ")`); console.log("1", await menu());
  await js(`[...document.querySelectorAll(".absolute.right-0 button")].find(b=>/^(Güncelle$|.*sürümüne güncelle|Update)/.test(b.textContent)).click()`); await wait(2500); await shot("2"); console.log("2", await menu()); await wait(4500); await shot("3"); console.log("3", await menu()); app.exit(0); });
