const { app, BrowserWindow } = require("electron"); const M=require("module"); require("fs").rmSync("/tmp/uk",{recursive:true,force:true}); app.setPath("userData","/tmp/uk");
const o=M._load; M._load=(r,...a)=>r==="node-hid"?{devicesAsync:async()=>[]}:o(r,...a);
require("/home/claude/uph/dist-electron/baslat.cjs"); const wait=n=>new Promise(r=>setTimeout(r,n));
app.commandLine.appendSwitch("autoplay-policy","no-user-gesture-required");
app.whenReady().then(async()=>{await wait(3500);const w=BrowserWindow.getAllWindows()[0],js=c=>w.webContents.executeJavaScript(c,true);
for(const g of [0.3,0]){await js(`navigator.mediaDevices.getDisplayMedia=async()=>{const c=new AudioContext(),o=c.createOscillator(),k=c.createGain(),d=c.createMediaStreamDestination();k.gain.value=${g};o.connect(k);k.connect(d);o.start();await c.resume();return d.stream};0`);const ok=await js("window.kokpitSes()");await wait(1200);console.log("SES",g,"basladi",ok,"duyuldu",await js("window.kokpitDinle()"))}app.exit(0)}).catch(e=>{console.log("HATA",e);app.exit(1)});
