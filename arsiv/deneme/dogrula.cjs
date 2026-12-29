const { app, BrowserWindow, ipcMain } = require("electron"); const fs=require("fs"),M=require("module"); fs.rmSync("/tmp/udd",{recursive:true,force:true}); app.setPath("userData","/tmp/udd");
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{await wait(3500);const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c);w.setContentSize(1000,640);await js(`localStorage.setItem("uph.lang",'"tr"')`);w.webContents.reload();await wait(3000);
 const b=t=>js(`(()=>{const x=[...document.querySelectorAll("button")].find(e=>e.textContent.trim().startsWith(${JSON.stringify(t)})||e.ariaLabel===${JSON.stringify(t)});x?.click();return !!x})()`),shot=async n=>fs.writeFileSync("/tmp/gez/d-"+n+".png",(await w.webContents.capturePage()).toPNG());
 await js(`document.querySelector("main li>button").click()`);await wait(1200);await b("WASD");await wait(200);await b("Açık");await wait(100);await b("4 tuşa yaz");await wait(900);await shot("rt");
 console.log("RT",JSON.stringify(await js(`[...document.querySelectorAll('.key[aria-pressed=true] small b')].map(e=>[e.textContent,getComputedStyle(e).color,getComputedStyle(e.closest('.key')).backgroundColor]).slice(0,1)`)));
 const key=async k=>{for(const type of ["keyDown","keyUp"]){w.webContents.sendInputEvent({type,keyCode:k});await wait(40)}};
 await b("Makrolar");await wait(300);w.focus();
 for(const k of ["A","B"]){await b("Tuşları kaydet");await wait(200);await key(k);await js(`[...document.querySelectorAll("button")].find(e=>e.textContent==="Kaydı bitir").dispatchEvent(new MouseEvent("mousedown",{bubbles:true}))`);await wait(200);await b("Makroyu sakla");await wait(300)}
 console.log("MAKRO",await js(`JSON.stringify(JSON.parse(localStorage.getItem("uph.macros")).map(m=>[m.name,m.events.map(e=>e.key).join("")]))`));
 ipcMain.removeHandler("update:apply");let says=s=>w.webContents.send("update:state",s);ipcMain.handle("update:apply",async()=>{says({state:"loading",version:"9.9.9",percent:37});await wait(900);says({state:"error"})});
 says({state:"setup",version:"9.9.9",notes:["n"]});await wait(300);await b("9.9.9 sürümünü");await wait(300);const strip=()=>js(`document.querySelector("header").nextElementSibling.innerText`);console.log("SERIT",JSON.stringify(await strip()));await shot("inis");await wait(1000);console.log("SERIT",JSON.stringify(await strip()));
 const A=(kind,label,id)=>({kind,label,deviceId:id,groupId:"g"}),L=["HyperX Cloud Alpha S) (0951:16ed","Arctis Nova Uzun Isimli Kulaklik) (1038:2232","Logitech G PRO X Kulaklik) (046d:0aaa","FIFINE HT6 Kulaklik) (3142:00c3"];
 await js(`navigator.mediaDevices.enumerateDevices=async()=>${JSON.stringify(L.map((l,i)=>A("audiooutput",`Kulaklık (${l})`,"h"+i)))};navigator.mediaDevices.dispatchEvent(new Event("devicechange"))`);await wait(700);
 for(let i=0;i<6;i++){await js(`document.querySelector("header button").click()`);await wait(150);await js(`document.querySelectorAll("main li>button:first-child")[${i}]?.click()`);await wait(300)}
 console.log("SEKME",await js(`(()=>{const n=document.querySelector("nav"),a=n.querySelector("[aria-current]").parentElement.getBoundingClientRect(),r=n.getBoundingClientRect();return [n.querySelectorAll("span").length,a.left>=r.left-1&&a.right<=r.right+1]+""})()`));await shot("sekme");
 await js(`navigator.mediaDevices.enumerateDevices=async()=>[];navigator.mediaDevices.dispatchEvent(new Event("devicechange"))`);await wait(600);console.log("KOPTU",await js(`document.querySelector("main h1").textContent`));
 app.exit(0)}).catch(e=>{console.log("HATA",e);app.exit(1)});
