const { app, BrowserWindow, ipcMain } = require("electron"); const fs=require("fs"),M=require("module"); fs.rmSync("/tmp/udr3",{recursive:true,force:true}); app.setPath("userData","/tmp/udr3");
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
app.whenReady().then(async()=>{await wait(4000);const S={speed:10,accel:1,lines:3,double:500,delay:1,rate:31},log=[];ipcMain.removeHandler("basic");ipcMain.handle("basic",(_e,k,v)=>{if(k!=null){S[k]=v;log.push(k+"="+v)}return {...S}});
 const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c);await js(`localStorage.setItem("uph.lang",'"${process.env.DIL||"tr"}"')`);w.webContents.reload();await wait(3000);
 const mk=(v,u)=>u.map((usage,i)=>({vendorId:v,productId:1,product:"USB DEVICE",usagePage:1,usage,interface:i,path:"p"+i}));
 const btn=t=>js(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)});b?.click();return !!b})()`);
 for(const [n,u] of [["mouse",[2]],["klavye",[6]]]){await js(`document.querySelector("header button").click()`);w.webContents.send("hid:changed",mk(n==="mouse"?0x9991:0x9992,u));await wait(3500);await js(`document.querySelector("main li button").click()`);await wait(3500);
  console.log(n,JSON.stringify(await js(`document.querySelector("main").innerText`)));fs.writeFileSync(`/tmp/r3-${n}.png`,(await w.webContents.capturePage()).toPNG());
  if(n==="mouse"){await btn("Kapalı");await wait(400);await btn("Değişiklikleri geri al");await wait(500);}else{await btn("Kısa");await wait(400);await btn("Windows varsayılanına dön");await wait(500);
   console.log("ortak",await btn("GearHub ile dene"));await wait(4000);console.log(JSON.stringify(await js(`document.querySelector("main").innerText`)));await btn("Geri dön");await wait(5000);
   console.log("tur",await btn("Bu klavye değil, mouse"));await wait(3500);console.log(JSON.stringify((await js(`document.querySelector("main").innerText`)).slice(0,120)));}}
 console.log("yazilan",log.join(" "));app.exit(0)}).catch(e=>{console.log("HATA",e);app.exit(1)});
