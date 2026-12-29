const { app, BrowserWindow, ipcMain } = require("electron"); const fs=require("fs"),M=require("module");
const DIL=process.env.DIL||"tr",TEMA=process.env.TEMA||"dark",W=+(process.env.W||1280),H=+(process.env.H||820),ud=`/tmp/udg-${DIL}-${TEMA}-${W}`;
fs.rmSync(ud,{recursive:true,force:true}); app.setPath("userData",ud);
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
const CHECK=`(()=>{const out=[],seen=new Set();
const lum=c=>{const f=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
const cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true});const rgba=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]};
const bgOf=e=>{const st=[];for(let n=e;n;n=n.parentElement){const c=rgba(getComputedStyle(n).backgroundColor);if(c[3]>0){st.push(c);if(c[3]>=1)break}}let b=[0,0,0];for(const c of st.reverse())b=b.map((v,i)=>v*(1-c[3])+c[i]*c[3]);return b};
const m=document.querySelector("main");if(m.scrollWidth>m.clientWidth+1)out.push("YATAY TASMA main "+m.scrollWidth+">"+m.clientWidth);
if(document.documentElement.scrollWidth>innerWidth+1)out.push("YATAY TASMA sayfa");
for(const e of document.querySelectorAll("body *")){if(e.closest("svg")||e.closest(":disabled"))continue;const t=[...e.childNodes].filter(n=>n.nodeType===3&&n.data.trim()).map(n=>n.data.trim()).join(" ")||(e.tagName==="INPUT"&&e.type!=="range"&&e.type!=="color"&&e.type!=="checkbox"?e.value||e.placeholder:"");if(!t)continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const cs=getComputedStyle(e);if(cs.visibility==="hidden")continue;
 const f=rgba(cs.color),b=bgOf(e),a=lum(f.slice(0,3)),c=lum(b),k=(Math.max(a,c)+.05)/(Math.min(a,c)+.05);if(k<3.5){const s="ZAYIF KONTRAST "+k.toFixed(1)+" "+t.slice(0,40);if(!seen.has(s)){seen.add(s);out.push(s)}}
 if(r.right>innerWidth+1&&!e.closest("nav")&&cs.position!=="fixed"){const s="SAGA TASAN "+t.slice(0,40);if(!seen.has(s)){seen.add(s);out.push(s)}}
 if(${DIL==="en"}&&/[çğışÇĞİŞöüÖÜ]/.test(t)&&!/Türkçe|sürücü listesi/.test(t)){const s="TURKCE KALMIS "+t.slice(0,80);if(!seen.has(s)){seen.add(s);out.push(s)}}
 if(e.tagName==="BUTTON"&&e.scrollWidth>e.clientWidth+2&&cs.overflow!=="visible"&&!e.className.includes("truncate")){out.push("KESIK DUGME "+t.slice(0,40))}
 if(/undefined|NaN|\\[object|\\{\\d\\}/.test(t))out.push("BOZUK YAZI "+t.slice(0,80));}
return out})()`;
app.whenReady().then(async()=>{await wait(3500);const S={speed:10,accel:1,lines:3,double:500,delay:1,rate:31};
 ipcMain.removeHandler("basic");ipcMain.handle("basic",(_e,k,v)=>{if(k!=null)S[k]=v;return {...S}});ipcMain.removeHandler("mic");let mic={volume:60,muted:false};ipcMain.handle("mic",(_e,n,c)=>(mic={...mic,...(c||{})}));
 ipcMain.removeHandler("front:apps");ipcMain.handle("front:apps",()=>[{app:"chrome",title:"YouTube - Google Chrome"},{app:"cs2",title:"Counter-Strike 2"}]);ipcMain.removeHandler("front:watch");ipcMain.handle("front:watch",()=>{});
 const w=BrowserWindow.getAllWindows()[0];w.setContentSize(W,H);const errs=[];w.webContents.on("console-message",e=>{if(e.level==="error"||e.level==="warning")errs.push(e.message.slice(0,200))});w.webContents.on("render-process-gone",()=>console.log("COKTU"));
 const js=c=>w.webContents.executeJavaScript(c);await js(`localStorage.setItem("uph.lang",'"${DIL}"');localStorage.setItem("uph.tema",'"${TEMA}"')`);w.webContents.reload();await wait(3000);
 let n=0;const see=async(name,shot)=>{await wait(350);const r=await js(CHECK);if(r.length||errs.length)console.log("== "+name,JSON.stringify([...r,...errs.splice(0).map(x=>"KONSOL "+x)],null,1));if(shot||r.length)fs.writeFileSync(`/tmp/gez/${DIL}-${TEMA}-${W}-${String(++n).padStart(2,"0")}-${name.replace(/[^\w-]/g,"_")}.png`,(await w.webContents.capturePage()).toPNG())};
 const nth=(sel,i)=>js(`(()=>{const l=document.querySelectorAll(${JSON.stringify(sel)}),b=l[${i}<0?l.length+${i}:${i}];b?.click();return !!b})()`);
 const aud=async list=>{await js(`navigator.mediaDevices.enumerateDevices=async()=>${JSON.stringify(list)};navigator.mediaDevices.dispatchEvent(new Event("devicechange"))`);await wait(700)};
 const home=()=>js(`document.querySelector("header button").click()`);
 await see("ana-demo",1);
 for(let c=0;c<2;c++){await home();await wait(200);await nth("main li>button:first-child",c);await wait(1500);const tabs=await js(`document.querySelectorAll("[role=tab]").length`);
  for(let t=0;t<tabs;t++){await nth("[role=tab]",t);const nm=await js(`document.querySelectorAll("[role=tab]")[${t}].textContent`);await wait(200);await see(`cihaz${c}-${nm}`,1);
   if(await js(`!!document.querySelector(".key")`)){await js(`document.querySelectorAll("main .cap")[0].click()`);await see(`cihaz${c}-${nm}-secili`,1)}}}
 const A=(kind,label,id)=>({kind,label,deviceId:id,groupId:"g"});
 await aud([A("audiooutput","Default - Kulaklık (HyperX Cloud Alpha S) (0951:16ed)","default"),A("audiooutput","Kulaklık (HyperX Cloud Alpha S) (0951:16ed)","h1"),A("audiooutput","Hoparlör (Realtek High Definition Audio)","r"),A("audioinput","Mikrofon (HyperX Cloud Alpha S) (0951:16ed)","m1"),A("audioinput","Mikrofon (HyperX QuadCast S) (0951:171f)","m2")]);
 await home();await see("ana-ses",1);
 const cards=await js(`document.querySelectorAll("main li>button:first-child").length`);
 for(let c=0;c<cards;c++){await home();await wait(200);const nm=await js(`document.querySelectorAll("main li>button:first-child")[${c}].innerText.split("\\n")[0]`);if(/Demo|demo/.test(nm))continue;await nth("main li>button:first-child",c);await wait(900);const tabs=await js(`document.querySelectorAll("[role=tab]").length`);if(!tabs)await see("ses-"+nm,1);
  for(let t=0;t<tabs;t++){await nth("[role=tab]",t);await see(`ses-${nm}-${t}`,1);if(t===0){await js(`(()=>{const g=[...document.querySelectorAll('[role=group]')].at(-2)||null;const b=[...document.querySelectorAll('[role=group]')][1]?.querySelector('button');b?.click()})()`);await see(`ses-${nm}-oto`,1);await js(`[...document.querySelectorAll("main button")].find(b=>/^(Program ekle|Add)/.test(b.textContent))?.click()`);await see(`ses-${nm}-prog`,1)}}}
 // tanınmayan cihazlar
 const mk=(v,p,u,name="USB DEVICE")=>u.map((usage,i)=>({vendorId:v,productId:p,product:name,usagePage:1,usage,interface:i,path:"p"+v+i}));
 w.webContents.send("hid:changed",[...mk(0x9991,1,[2]),...mk(0x9992,1,[6],"Very Long Gaming Mechanical Keyboard Name With Many Words 2.4G Wireless Receiver Edition")]);await wait(4500);await home();await see("ana-taninmayan",1);
 for(const c of [0,1]){await home();await wait(200);await nth("main li>button:first-child",c);await wait(3500);await see("taninmayan"+c,1)}
 w.webContents.send("hid:changed",[]);await wait(500);await see("takili-degil",1);
 for(let p=0;p<3;p++){await nth("header div.shrink-0>button",p);await wait(500);await see("sayfa"+p,1);const tabs=await js(`document.querySelectorAll("main [role=tab], main [role=group] button").length`);if(p<2)for(let t=0;t<Math.min(tabs,8);t++){await nth("main [role=tab], main [role=group] button",t);await see(`sayfa${p}-${t}`,t<8)}}
 await js(`document.querySelectorAll("main ul button:not(:disabled)")[0]?.click()`);await see("marka-ic");
 await nth('header [aria-expanded]',0);await see("menu",1);await nth('header [aria-expanded]',0);
 for(const s of [{state:"ready",version:"9.9.9",notes:["Bir not"]},{state:"setup",version:"9.9.9",notes:["Not"]},{state:"store",version:"9.9.9"},{state:"loading",version:"9.9.9",percent:40},{state:"error"}]){w.webContents.send("update:state",s);await see("guncelleme-"+s.state,1);await nth('header [aria-expanded]',0);await see("guncelleme-menu-"+s.state,s.state==="loading");await nth('header [aria-expanded]',0)}
 console.log("BITTI",DIL,TEMA,W);app.exit(0)}).catch(e=>{console.log("HATA",e);app.exit(1)});
