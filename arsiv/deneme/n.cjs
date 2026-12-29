const { app, BrowserWindow } = require("electron"); const fs = require("fs"), path = require("path"), crypto = require("crypto");
app.setPath("userData", "/tmp/uphdata"); const dir = "/tmp/uphdata/urunler/gorseller"; fs.mkdirSync(dir, { recursive: true });
const P = (title, vendor, type, k) => ({ title, vendor, type, handle: k, image: `https://cdn.shopify.com/${k}.png` });
const list = [{ ...P("Wraith W65 Klavye (Manyetik Switch / HE)", "Wraith Esports", "Keyboard", "w"), colors: [["Phantom White","w"],["Cyber Blue","b"],["Stealth Black","s"]].map(([name,k]) => ({ name, image: `https://cdn.shopify.com/${k}.png` })) }, P("WLMouse Beast G Max Wireless Mouse", "WLmouse", "Mouse", "m")];
fs.writeFileSync("/tmp/uphdata/urunler/urunler3.json", JSON.stringify({ at: Date.now(), list }));
for (const k of ["w", "b", "s", "m"]) for (const w of [360, 1400]) fs.copyFileSync(`/tmp/${k}.png`, path.join(dir, crypto.createHash("sha256").update(`https://cdn.shopify.com/${k}.png?width=${w}`).digest("hex").slice(0, 32)));
require("/home/claude/uph/dist-electron/main.cjs"); const wait = (n) => new Promise(r => setTimeout(r, n));
app.whenReady().then(async () => { await wait(4000); const w = BrowserWindow.getAllWindows()[0], js = (c, u) => w.webContents.executeJavaScript(c, u), shot = async (n) => { await wait(1200); fs.writeFileSync(`/home/claude/shots/${n}.png`, (await w.webContents.capturePage()).toPNG()); };
  w.webContents.on("console-message", (e) => console.log("CONSOLE", e.message));
  w.webContents.send("hid:changed", [{ vendorId: 0x2e3c, productId: 1, product: "Wraith W65", usagePage: 1, usage: 6, interface: 0, path: "x" }, { vendorId: 0x36a7, productId: 0xa860, product: "WLmouse Beast G Max", usagePage: 1, usage: 2, interface: 0, path: "y" }]); await shot("g1");

  await js(`localStorage.setItem("uph.picks", JSON.stringify({"14139:4640":{title:"Wraith W65 Klavye",vendor:"Wraith Esports",type:"Keyboard",image:"https://cdn.shopify.com/w.png",handle:"w"}})); location.reload()`).catch(()=>{}); await wait(2500);
  w.webContents.send("hid:changed", [{ vendorId: 0x373b, productId: 0x1220, product: "ATK RS7 Air", usagePage: 1, usage: 6, interface: 0, path: "z" }]); await wait(1500);
  await js(`document.querySelector('[aria-label*="RS7"][aria-label*="takılan"]').click()`); await wait(600);
  const tile = (t) => js(`[...document.querySelectorAll("dialog li button")].find(b=>b.textContent.includes(${JSON.stringify(t)})).click()`);
  await tile("W65"); await shot("n1"); await tile("RS7"); await shot("n2"); console.log("VIEWS", w.contentView.children.length, "PICKS", await js('localStorage.getItem("uph.picks")')); app.exit(0); });
