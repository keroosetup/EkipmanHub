const { app, BrowserWindow } = require("electron"),fs=require("fs"),M=require("module");
fs.rmSync("/tmp/udmad",{recursive:true,force:true});app.setPath("userData","/tmp/udmad");
const D=(p)=>[{vendorId:0x373b,productId:p,product:"MAD68",usagePage:1,usage:6,interface:0,path:"a"+p},{vendorId:0x373b,productId:p,product:"MAD68",usagePage:0xff60,usage:0x61,interface:1,path:"b"+p}];
const o=M._load;M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[...D(0x105c),...D(0x1124)]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs");const wait=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{await wait(4000);const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c,true);w.setContentSize(1000,700);await js(`localStorage.setItem("uph.lang",'"tr"')`);w.webContents.reload();await wait(2500);
const urls=()=>w.contentView.children.map(v=>v.webContents?.getURL()).filter(u=>u&&!u.startsWith("file")&&!u.startsWith("app")).join(" ");
const cards=await js(`[...document.querySelectorAll("main li>button:first-child")].map(b=>b.textContent)`);console.log("KART",JSON.stringify(cards));
for(let i=1;i<cards.length;i++){await js(`document.querySelector("nav button, aside button")?.click()`);await wait(500);
 await js(`[...document.querySelectorAll("main li>button:first-child")][${i}]?.click()`);await wait(3000);
 console.log("MAD",await js(`document.querySelector("main h1").textContent`),"|",await js(`[...document.querySelectorAll("main header button")].map(b=>b.textContent).join(" , ")`),"|",urls(),"| tasma",await js(`document.querySelector("main").scrollWidth>document.querySelector("main").clientWidth`));
 await js(`[...document.querySelectorAll("main header button")].find(b=>/çıkmıyorsa/.test(b.textContent))?.click()`);await wait(2500);console.log("MAD  oburu",urls());
 fs.writeFileSync("/tmp/mad"+i+".png",(await w.webContents.capturePage()).toPNG());await js(`[...document.querySelectorAll("main header button")].find(b=>/Geri/.test(b.textContent))?.click()`);await wait(400)}
app.exit(0)}).catch(e=>{console.log("HATA",e);app.exit(1)});
