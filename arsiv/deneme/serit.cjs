const { app, BrowserWindow } = require("electron"); const fs=require("fs"),M=require("module"); fs.rmSync("/tmp/uds",{recursive:true,force:true}); app.setPath("userData","/tmp/uds");
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{await wait(3000);const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c);await js(`localStorage.setItem("uph.lang",'"tr"')`);w.webContents.reload();await wait(2500);
 for(const s of ["ready","setup","store"]){w.webContents.send("update:state",{state:s,version:"9.9.9",notes:["n"]});await wait(300);console.log("SERIT",s,JSON.stringify(await js(`document.querySelector("header").nextElementSibling.innerText`)))}
 fs.writeFileSync("/tmp/gez/serit.png",(await w.webContents.capturePage()).toPNG());app.exit(0)});
