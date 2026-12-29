const { app, BrowserWindow } = require("electron"); const M=require("module"),cp=require("child_process"),net=require("net"),E=require("events"),fs=require("fs");
const PART=+process.env.PART,OF=+process.env.OF,ud="/tmp/uk"+PART; fs.rmSync(ud,{recursive:true,force:true}); app.setPath("userData",ud); fs.mkdirSync("/tmp/kk"+PART,{recursive:true}); process.chdir("/tmp/kk"+PART);
const b=s=>Buffer.from(s).toString("base64"); let now="X"; const log=[];
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
cp.spawn=(exe,args)=>{const c=net.connect(args.at(-1).startsWith("kokpit")?"\\\\.\\pipe\\"+args.at(-1):args.at(-1),()=>c.write("ready\n"));c.on("error",()=>{});let q="";c.on("data",d=>{q+=d;let i;while((i=q.indexOf("\n"))>=0){const l=q.slice(0,i);q=q.slice(i+1);if(!/^sync/.test(l))log.push(l.split("|")[0]);c.write((l.startsWith("list")?`ok|${b("h")};${b("Hoparlor (Realtek)")};0|${b("k")};${b("Kulaklik ("+now+")")};1`:l.startsWith("route")?"ok;30;0":l==="sync"?"ok;0.4;0.2":"ok")+"\n")}});return new E()};
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
const list=JSON.parse(fs.readFileSync("/tmp/kulakliklar.json")).filter((_,i)=>i%OF===PART);
app.whenReady().then(async()=>{await wait(3500);Object.defineProperty(process,"platform",{value:"win32"});const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c,true);w.setContentSize(1266,780);await js(`localStorage.setItem("uph.lang",'"tr"');localStorage.setItem("uph.auto",'false')`);w.webContents.reload();await wait(2500);
 await js(`AudioContext.prototype.setSinkId=async()=>{};navigator.mediaDevices.getDisplayMedia=async()=>{window.OLD?.close();const c=window.OLD=new AudioContext(),o=c.createOscillator(),k=c.createGain(),d=c.createMediaStreamDestination();k.gain.value=.3;o.connect(k);k.connect(d);o.start();await c.resume();return d.stream};0`);
 const until=async(c,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await js(c))return true;await wait(120)}return false};
 for(const [raw,id,want] of list){now=raw;log.length=0;const label=id?`Kulaklik (${raw}) (${id})`:`Kulaklik (${raw})`;
  await js(`(()=>{navigator.mediaDevices.enumerateDevices=async()=>[{kind:"audiooutput",label:${JSON.stringify(label)},deviceId:"k",groupId:"g"},{kind:"audiooutput",label:"Hoparlor (Realtek)",deviceId:"h",groupId:"h"}];navigator.mediaDevices.dispatchEvent(new Event("devicechange"));return 0})()`);
  await js(`[...document.querySelectorAll("header button")][0].click()`);
  const card=`[...document.querySelectorAll("main li>button:first-child")].find(b=>b.textContent.includes(${JSON.stringify(want)}))`;
  if(!(await until(`!!(${card})`,4000))){console.log("KART YOK",want,label,"|",await js(`[...document.querySelectorAll("main li>button:first-child")].map(b=>b.textContent.slice(0,60)).join(" / ")`));continue}
  await js(`${card}.click()`);await wait(250);const press=t=>js(`(()=>{const x=[...document.querySelectorAll("main .cap")].find(b=>b.textContent===${JSON.stringify(t)});x?.click();return !!x})()`),on=t=>`[...document.querySelectorAll('main .cap[aria-pressed=true]')].some(b=>b.textContent===${JSON.stringify(t)})`;
  const r=[];r.push(await press("Oyun")&&await until(`/Ses kulaklığına ulaşıyor/.test(document.querySelector("main").textContent)&&${on("Oyun")}`,9000));
  for(const m of ["Film","Müzik"]){await press(m);r.push(await until(on(m),4000))}
  await press("Kapalı");r.push(await until(on("Kapalı"),4000));await until(`true`,10);await wait(350);const ok=r.every(Boolean)&&log.includes("route")&&log.includes("unroute");
  console.log(ok?"TAMAM":"HATA",want,id||"jak",ok?"":r.join()+" "+log.join(" ")+" | "+await js(`[...document.querySelectorAll("main [role=status]")].map(e=>e.textContent).join(" / ")`));}
 console.log("BITTI");app.exit(0)}).catch(e=>{console.log("COKTU",e);app.exit(1)});
