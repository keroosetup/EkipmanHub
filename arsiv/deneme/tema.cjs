const { app, BrowserWindow, ipcMain } = require("electron"); const fs=require("fs"),M=require("module"); fs.rmSync("/tmp/udt",{recursive:true,force:true}); app.setPath("userData","/tmp/udt");
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{await wait(4000);ipcMain.removeHandler("basic");ipcMain.handle("basic",()=>({speed:10,accel:1,lines:3,double:500,delay:1,rate:31}));
 const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c),shot=async n=>{await wait(500);fs.writeFileSync(`/tmp/tema-${n}.png`,(await w.webContents.capturePage()).toPNG())};
 const btn=t=>js(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)}||b.ariaLabel===${JSON.stringify(t)});b?.click();return !!b})()`);
 await js(`localStorage.setItem("uph.lang",'"tr"')`);w.webContents.reload();await wait(3500);
 console.log("tema",await js("document.documentElement.dataset.theme+getComputedStyle(document.body).backgroundColor"));
 await btn("Program ayarları");await shot("koyu-menu");await btn("Aydınlık");await shot("acik-menu");console.log("sonra",await js("document.documentElement.dataset.theme+localStorage.getItem('uph.tema')"));await btn("Program ayarları");
 for(const t of ["acik","koyu"]){if(t==="koyu"){await btn("Program ayarları");await btn("Karanlık");await btn("Program ayarları")}
  await js(`document.querySelector("header button").click()`);await wait(300);await js(`document.querySelectorAll("main li button")[0].click()`);await wait(1500);await shot(t+"-cihaz1");
  await js(`document.querySelector("header button").click()`);await wait(300);await js(`[...document.querySelectorAll("main li>button")].at(-1).click()`);await wait(1500);await btn("DPI");await shot(t+"-cihaz2");await btn("Testler");await shot(t+"-test");await btn("Markalar");await shot(t+"-marka");}
 app.exit(0)}).catch(e=>{console.log("HATA",e);app.exit(1)});
