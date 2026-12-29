const {app,BrowserWindow,shell}=require("electron");app.setPath("userData","/tmp/uds2");Object.defineProperty(process,"windowsStore",{value:true});
app.relaunch=()=>console.log("YENIDEN BASLAT");app.quit=()=>console.log("KAPAN");shell.openExternal=async u=>console.log("STORE ACILDI",u);
require("/tmp/eski/dist-electron/baslat.cjs");const wait=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{let w;while(!(w=BrowserWindow.getAllWindows()[0]))await wait(50);await wait(7000);const js=c=>w.webContents.executeJavaScript(c);
const menu=()=>js(`document.querySelector(".absolute.right-0").innerText.split("\\n").filter(Boolean).slice(-6).join(" | ")`);
await js(`[...document.querySelectorAll("header button")].at(-1).click()`);await wait(500);console.log("ONCE",await menu());
await js(`[...document.querySelectorAll(".absolute.right-0 button")].find(b=>/Güncelleme denetle|Check for updates/.test(b.textContent))?.click()`);await wait(9000);console.log("SONRA",await menu());
await js(`[...document.querySelectorAll(".absolute.right-0 button")].find(b=>/yeniden başlat|restart/i.test(b.textContent))?.click()`);await wait(700);app.exit(0)});
