// Sanal ses kartında gerçek ses: uygulamanın ses yolu, ses testi ve mikrofon testi çalar; sonuç kartın çıkışından kaydedilip ölçülür.
// Önce: bash e2e/ses-sanal.sh (sanal kart), sonra: python3 e2e/ses-sanal.py
const { app, BrowserWindow, session } = require("electron");
const { spawn } = require("node:child_process");
const { buildSync } = require("esbuild");
const path = require("node:path");
const fs = require("node:fs");
const out = "/tmp/sanalses";
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const kaydet = (kaynak, ad, sn) => new Promise((done) => {
  const f = `${out}/${ad}.raw`;
  const p = spawn("sh", ["-c", `timeout ${sn} parec -d ${kaynak} --format=float32le --rate=48000 --channels=2 --latency-msec=20 > ${f}`]);
  p.on("close", () => done(f));
});
app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  buildSync({ stdin: { contents: `export { SoundPath } from "./src/sound/graph"; export { ToneTester } from "./src/sound/tone-test"; export { MicTester } from "./src/sound/mic-test"; export { gainsOf } from "./src/sound/modes";`, resolveDir: path.join(__dirname, ".."), loader: "ts" }, bundle: true, format: "iife", globalName: "S", outfile: `${out}/s.js` });
  fs.writeFileSync(`${out}/s.html`, `<meta charset="utf-8"><script src="s.js"></script>`);
  session.defaultSession.setPermissionRequestHandler((_w, _p, ok) => ok(true));
  session.defaultSession.setPermissionCheckHandler(() => true);
  const w = new BrowserWindow({ show: false });
  w.webContents.on("console-message", (e) => console.log("sayfa:", e.message));
  await w.loadFile(`${out}/s.html`);
  const js = (c) => w.webContents.executeJavaScript(c, true);
  await js("navigator.mediaDevices.getUserMedia({audio:true}).then((s)=>s.getTracks().forEach((t)=>t.stop()))");
  const list = await js("navigator.mediaDevices.enumerateDevices().then((l)=>l.map(({kind,label,deviceId})=>({kind,label,deviceId})))");
  console.log(list.map((d) => `${d.kind}:${d.label}`).join(" | "));
  const sink = (n) => list.find((d) => d.kind === "audiooutput" && d.deviceId !== "default" && d.label.includes(n)).deviceId;
  const mic = list.find((d) => d.kind === "audioinput" && d.deviceId !== "default" && d.label.includes("SanalMikrofon"));
  // 1. Ses testi: sol, sağ, iki kanal
  for (const [ad, pan] of [["sol", -1], ["sag", 1], ["iki", 0]]) {
    const k = kaydet("kulaklik.monitor", `ton-${ad}`, 2);
    await wait(300);
    await js(`(window.t ??= new S.ToneTester({onState(){},onError:(e)=>console.log(e)})).play({sink:${JSON.stringify(sink("SanalKulaklik"))},volume:50,pan:${pan},sweep:false})`);
    await k;
    await js("window.t.stop()");
    await wait(600);
  }
  await js("window.t.stop()");
  // 2. Ses modları: Windows'un sesi yerine sanal kaynaktan gelen on frekanslı deneme sesi, gerçek ekolayzerden geçip kulaklığa çalınır
  const deneme = spawn("paplay", ["-d", "mikkaynak", `${out}/deneme.wav`]);
  await wait(500);
  await js(`navigator.mediaDevices.getDisplayMedia = async () => { const s = await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:${JSON.stringify(mic.deviceId)}},echoCancellation:false,noiseSuppression:false,autoGainControl:false}}); return s; }; 0`);
  await js(`S.SoundPath.start(${JSON.stringify(sink("SanalKulaklik"))}, S.gainsOf("off"), (_p,why)=>console.log("koptu",why)).then((p)=>{window.p=p; return !!p})`).then((ok) => console.log("yol açıldı:", ok));
  await wait(3000); // deneme sesi yerine otursun
  for (const m of ["off", "game", "film", "music"]) {
    await js(`window.p.ramp(S.gainsOf("${m}")); 0`);
    await wait(700);
    const bos = kaydet("hoparlor.monitor", `bos-${m}`, 6);
    await kaydet("kulaklik.monitor", `mod-${m}`, 6);
    await bos;
  }
  console.log("ses duyuluyor:", await js("window.p.hears()"));
  await js("window.p.stop()");
  deneme.kill();
  await wait(3500);
  // 3. Mikrofon testi: sessizken ve konuşurken gösterge
  const olc = async (ms) => { await js("window.enc=0"); await wait(ms); return js("window.enc"); };
  await js(`window.m = new S.MicTester({onLevel:(l)=>{window.enc=Math.max(window.enc??0,l)},onState(){},onError:(e)=>console.log("mik hata",e)}); window.m.start(${JSON.stringify(mic.label)}, false).then(() => 0)`);
  await wait(500);
  const sessiz = await olc(3000);
  const konus = spawn("paplay", ["-d", "mikkaynak", process.env.SES ?? "/tmp/ses-ornek/konusma.wav"]);
  const konusma = await olc(12000);
  konus.kill();
  await js("window.m.stop()");
  console.log(JSON.stringify({ mikrofonSessiz: sessiz, mikrofonKonusma: konusma }));
  app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
