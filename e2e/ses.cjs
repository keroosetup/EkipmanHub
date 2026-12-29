// Ses motoru gerçek Chromium'da: sahte bir Windows yardımcısı ve üretilmiş ses ile modlar, gürültü engelleme, çökme ve çıkış.
// SES=<konuşma içeren .wav> npx electron --no-sandbox e2e/ses.cjs
const { EventEmitter } = require("node:events");
const net = require("node:net");
const cp = require("node:child_process");
const { app } = require("electron");
const { start } = require("./ortam.cjs");

app.commandLine.appendSwitch("disable-audio-output");
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");
app.commandLine.appendSwitch("use-fake-device-for-media-stream");
app.commandLine.appendSwitch("use-file-for-fake-audio-capture", process.env.SES ?? "/tmp/ses-ornek/konusma.wav");

const HEADSET = "Kulaklık (HyperX Cloud II)";
const SPEAKER = "Hoparlör (Realtek(R) Audio)";
const MIC = "Mikrofon (HyperX Cloud II)";
const e64 = (s) => Buffer.from(s, "utf8").toString("base64");
const d64 = (s) => Buffer.from(s, "base64").toString("utf8");
/** Bilgisayarın ses durumu: uygulama kapanınca bunun baştaki hâline dönmesi gerekir. */
const PC = { def: "h", muted: false, mic: 70, cut: 0, peak: 0, reach: 0, front: "explorer", route: null, gate: false, log: [], socket: null, opened: 0 };
const ids = { h: HEADSET, r: SPEAKER };
function answer(line) {
  const [name, ...a] = line.split("|");
  if (name !== "sync" && name !== "front") PC.log.push(line.replace(/\|[A-Za-z0-9+/=]{8,}/g, (x) => `|${d64(x.slice(1))}`));
  const back = (restore) => {
    if (!PC.route) return;
    if (restore) PC.def = PC.route.home;
    PC.muted = false;
    PC.route = null;
  };
  switch (name) {
    case "list": return `ok|${Object.entries(ids).map(([id, n]) => `${e64(id)};${e64(n)};${PC.def === id ? 1 : 0}`).join("|")}`;
    case "route": back(true); PC.route = { via: d64(a[0]), home: d64(a[2]) }; PC.def = PC.route.via; PC.muted = true; return "ok;40;0";
    case "sync": return !PC.route ? "off" : PC.def === PC.route.via ? `ok;${PC.peak.toFixed(4)};${PC.reach.toFixed(4)}` : "changed";
    case "unroute": back(a[0] === "1"); return "ok";
    case "fix": if (PC.def === d64(a[0])) PC.def = d64(a[3]); PC.muted = a[2] === "1"; return "ok";
    case "mic": if (a[1]) PC.mic = Number(a[1]); return `${PC.mic};0`;
    case "gate": PC.gate = true; return "ok";
    case "cut": PC.cut = Number(a[0]); return `ok;${PC.cut}`;
    case "ungate": PC.gate = false; PC.cut = 0; return "ok";
    case "front": return `ok;${e64(PC.front)}`;
    case "apps": return `ok|${e64("cs2")};${e64("Counter-Strike 2")}`;
    default: return "ok;10;1;3;500;1;31";
  }
}
const spawn = cp.spawn;
cp.spawn = (cmd, args, options) => {
  if (cmd !== "powershell.exe") return spawn(cmd, args, options);
  const child = Object.assign(new EventEmitter(), { kill() {} });
  PC.opened++;
  const socket = net.connect(`\\\\.\\pipe\\${args.at(-1)}`, () => socket.write("ready\n"));
  let rest = "";
  socket.on("data", (b) => {
    const lines = (rest + b).split("\n");
    rest = lines.pop();
    for (const l of lines) socket.write(`${answer(l)}\n`);
  });
  socket.on("error", () => undefined);
  PC.socket = socket;
  return child;
};
Object.defineProperty(process, "platform", { value: "win32" });

// Windows'un ses yakalaması yerine üretilmiş bir ton; kulaklık çıkışı yerine seçilen çıkışın adı tutulur.
const page = `
  window.__yakala = 0;
  navigator.mediaDevices.getDisplayMedia = async () => {
    window.__yakala++;
    if (window.__yakalama === "yok") throw new DOMException("izin yok", "NotAllowedError");
    const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(), out = c.createMediaStreamDestination();
    g.gain.value = window.__sessiz ? 0 : 0.3;
    o.connect(g).connect(out); o.start();
    const canvas = document.createElement("canvas"); canvas.getContext("2d");
    return window.__akis = new MediaStream([...out.stream.getAudioTracks(), ...canvas.captureStream(1).getVideoTracks()]);
  };
  AudioContext.prototype.setSinkId = async function (id) { window.__cikis = id; };
  const mic = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = (c) => mic({ audio: { ...c.audio, deviceId: undefined } });
`;
const AUDIO = [
  { kind: "audiooutput", deviceId: "default", label: `Varsayılan - ${HEADSET} (0951:16a4)` },
  { kind: "audiooutput", deviceId: "h", label: `${HEADSET} (0951:16a4)` },
  { kind: "audiooutput", deviceId: "r", label: SPEAKER },
  { kind: "audioinput", deviceId: "m", label: `${MIC} (0951:16a4)` },
];
start({ name: "ses", audio: AUDIO, page }).then(async (t) => {
  const problems = [];
  const check = (name, ok, extra = "") => {
    console.log(ok ? "tamam " : "HATA  ", name, ok ? "" : typeof extra === "string" ? extra : JSON.stringify(extra));
    if (!ok) problems.push(name);
  };
  const text = () => t.js(`document.querySelector("main").innerText`);
  const has = (s, ms = 8000) => t.until(`document.querySelector("main").innerText.includes(${JSON.stringify(s)})`, ms);
  const gone = (s, ms = 8000) => t.until(`!document.querySelector("main").innerText.includes(${JSON.stringify(s)})`, ms);
  const press = (label, group) => t.js(`(() => { const root = ${group ? `document.querySelector('[aria-label=${JSON.stringify(group)}]')` : `document.querySelector("main")`}; const b = [...(root?.querySelectorAll("button") ?? [])].find((x) => x.innerText.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`);
  const tab = (label) => t.js(`(() => { const b = [...document.querySelectorAll("[role=tab]")].find((x) => x.innerText.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`);
  const until = async (test, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await t.wait(50)) if (test()) return true; return false; };
  const open = async () => { await t.js(`[...document.querySelectorAll("main ul > li.card")].find((x) => x.innerText.includes("HyperX")).querySelector("button").click()`); await has("Programa göre değişsin"); };
  const BUSY = "Mod açıkken Windows'un ses listesinde";
  await t.until(`document.querySelectorAll("main ul > li.card").length > 0`);
  await open();

  // Mod açma, geçiş, kapatma
  await press("Oyun", "Ses modu");
  check("oyun modu açıldı", await has(BUSY), await text());
  check("Windows sesi geçici çıkışa alındı", PC.def === "r" && PC.muted, PC);
  check("ses kulaklığa veriliyor", (await t.js("window.__cikis")) === "h");
  PC.peak = 0.5;
  PC.reach = 0.3;
  check("sesin ulaştığı yazıyor", await has("Ses kulaklığına ulaşıyor.", 12000), await text());
  check("yakalanan ses gerçekten duyuluyor", (await t.js("window.kokpitDinle()")) === true);
  await press("Müzik", "Ses modu");
  await t.wait(500);
  check("başka moda geçmek sesi kesmiyor", (await t.js("window.__yakala")) === 1 && PC.log.filter((l) => l.startsWith("route")).length === 1, PC.log);
  await press("Kapalı", "Ses modu");
  check("mod kapandı", await gone(BUSY));
  check("Windows eski çıkışına döndü", await until(() => PC.def === "h" && !PC.muted), PC);

  // Kullanıcı Windows'ta başka çıkış seçer
  await press("Film", "Ses modu");
  await has(BUSY);
  PC.def = "h";
  check("başka çıkış seçilince mod durur ve nedeni yazar", await has("başka bir ses çıkışı seçildiği için"), await text());
  check("kullanıcının seçtiği çıkışa dokunulmadı", PC.def === "h" && !PC.route, PC);

  // Sürücü sesi kesiyor: ikinci yol denenir, o da sessizse her şey geri alınır
  await t.js("window.__sessiz = true");
  const before = await t.js("window.__yakala");
  await press("Oyun", "Ses modu");
  await has(BUSY);
  check("sessiz sürücüde mod kapanır ve nedeni yazar", await has("ses sürücüsü ses modunda sesi kesiyor", 15000), await text());
  check("önce ikinci yol denendi", (await t.js("window.__yakala")) - before === 2, await t.js("window.__yakala"));
  check("Windows eski çıkışına döndü (sessiz sürücü)", await until(() => PC.def === "h" && !PC.muted), PC);
  await t.js("window.__sessiz = false");

  // Ses hiç alınamıyor
  await t.js(`window.__yakalama = "yok"`);
  await press("Oyun", "Ses modu");
  check("ses alınamazsa nedeni yazar", await has("Windows ses akışı alınamadı", 9000), await text());
  check("ses alınamazsa Windows'a dokunulmamış gibi kalır", PC.def === "h" && !PC.muted && !PC.route, PC);
  await t.js(`window.__yakalama = ""`);

  // Yardımcı program çöker
  await press("Oyun", "Ses modu");
  await has(BUSY);
  PC.socket.destroy();
  PC.route = null; // Gerçek yardımcı kapanırken kendisi de geri alır; almadığı en kötü durum denenir.
  check("yardımcı çökünce mod durur", await gone(BUSY, 9000), await text());
  check("yardımcı çökünce bilgisayar sessiz kalmaz", await until(() => PC.def === "h" && !PC.muted), PC);
  check("yardımcı çökünce doğru neden yazıyor", (await text()).includes("Windows ses akışını kesti."), await text());

  // Ekran çöker: Windows geri alınır, açılınca mod kendiliğinden sürer
  await press("Oyun", "Ses modu");
  await has(BUSY);
  const routes = PC.log.filter((l) => l.startsWith("route")).length;
  t.w.webContents.forcefullyCrashRenderer();
  check("ekran çökünce ses geri alındı ve mod yeniden kuruldu", await until(() => PC.log.filter((l) => l.startsWith("route")).length === routes + 1, 15000), PC.log.slice(-6));
  check("çökmeden hemen sonra yol bırakıldı", PC.log.lastIndexOf("unroute|1") < PC.log.findLastIndex((l) => l.startsWith("route")) && PC.log.includes("unroute|1"));
  await t.until(`document.querySelectorAll("main ul > li.card").length > 0`);
  t.messages.length = 0;
  await t.wait(500);
  await open();
  check("açılınca modun açık olduğu görünüyor", await has(BUSY), await text());
  await press("Kapalı", "Ses modu");
  await gone(BUSY);

  // Programa göre mod
  await press("Açık", "Programa göre değişsin");
  await t.wait(300);
  PC.front = "cs2";
  check("oyun öne gelince Oyun modu kendiliğinden açılıyor", await has("açık: Oyun", 9000), await text());
  check("programa göre mod Windows'a uygulandı", await until(() => PC.def === "r"), PC);
  PC.front = "notepad";
  check("oyundan çıkınca kullanıcının seçimine dönüyor", await until(() => PC.def === "h", 20000), PC);
  await press("Kapalı", "Programa göre değişsin");

  // Gürültü engelleme: gerçek RNNoise, gerçek konuşma kaydı
  await tab("Mikrofon");
  await has("Gürültü engelleme");
  await press("Açık", "Gürültü engelleme");
  check("gürültü engelleme açıldı", await has("mikrofon", 9000) && (await until(() => PC.gate)), await text());
  check("sessizlikte mikrofon kısılıyor", (await has("Sessizlik var, mikrofon kısık.", 15000)) && (await until(() => PC.cut === 24)), [PC.cut, await text()]);
  check("konuşunca mikrofon açılıyor", (await has("Seni duyuyor, mikrofon açık.", 15000)) && (await until(() => PC.cut === 0)), [PC.cut, await text()]);
  check("yeniden sessizlikte yine kısılıyor", await until(() => PC.cut === 24, 15000), PC.cut);
  await press("Seviyeyi izle");
  check("ses seviyesi çubuğu oynuyor", await t.until(`Number(document.querySelector("[role=meter]").getAttribute("aria-valuenow")) > 5`, 15000));
  await press("Durdur");
  await press("Kapalı", "Gürültü engelleme");
  check("kapatınca mikrofon eski düzeyinde", await until(() => !PC.gate && PC.cut === 0 && PC.mic === 70), PC);

  // Çıkış: her şey açıkken kapatılır
  await press("Açık", "Gürültü engelleme");
  await until(() => PC.gate);
  await tab("Ses modu");
  await press("Oyun", "Ses modu");
  await has(BUSY);
  // Chromium'un geliştiriciye verdiği bu öğüt hata değildir: düğüm, programla gelen motorda çalışır.
  const real = t.messages.filter((m) => !m.includes("ScriptProcessorNode is deprecated"));
  check("konsolda hata yok", !real.length, real.join(" | "));
  const end = () => {
    check("çıkınca Windows sesi eski hâline döndü", PC.def === "h" && !PC.muted && !PC.route, PC);
    check("çıkınca mikrofon eski hâline döndü", !PC.gate && PC.cut === 0 && PC.mic === 70, PC);
    console.log(problems.length ? `BAŞARISIZ: ${problems.join("; ")}` : "HEPSİ TAMAM");
    process.exit(problems.length ? 1 : 0);
  };
  app.on("will-quit", end);
  app.quit();
  setTimeout(() => { check("4 saniyede kapandı", false); end(); }, 4000);
}).catch((e) => { console.error(e); process.exit(1); });
