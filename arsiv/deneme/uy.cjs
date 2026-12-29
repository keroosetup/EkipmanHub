const el=require("electron"); const { app, BrowserWindow } = el; const fs=require("fs"),M=require("module"); fs.rmSync("/tmp/udu",{recursive:true,force:true}); app.setPath("userData","/tmp/udu");
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{await wait(4000);const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c);await js(`localStorage.setItem("uph.lang",'"tr"')`);w.webContents.reload();await wait(3500);
 const has=()=>js(`document.querySelector("[role=alert]")?.innerText??"yok"`);console.log("once",await has());
 w.webContents.send("update:state",{state:"ready",version:"1.8.0",notes:["Örnek yenilik","İkinci yenilik"]});await wait(600);console.log("sonra",JSON.stringify(await has()));fs.writeFileSync("/tmp/uy.png",(await w.webContents.capturePage()).toPNG());
 await js(`[...document.querySelectorAll("button")].find(b=>b.textContent==="Sonra").click()`);await wait(300);console.log("kapali",await has());
 w.webContents.send("update:state",{state:"ready",version:"1.8.1"});await wait(300);console.log("yeni",JSON.stringify(await has()));app.exit(0)}).catch(e=>{console.log("HATA",e);app.exit(1)});
