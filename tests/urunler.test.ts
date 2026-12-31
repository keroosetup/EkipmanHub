import { writeFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import type { KeyboardClient, KeyboardState, MouseClient, MouseState } from "../src/shared/types";
import { audio as sahteSes, fakeAudio } from "./fake-audio";
import { fakeDesktop } from "./fake-desktop";
import { sesli, sesSatiri, tak, urunler, type Urun } from "./urun-listesi";

/* Her ürün tek tek: tanıma, ad, kimlik, tür, ayar yazma, profil ve çıkarma. RAPOR=<dosya> sonuçları yazar. */
vi.mock("../src/vendor/rnnoise.js", () => ({
  default: () => ({ ready: Promise.resolve({ _rnnoise_create: () => 1, _rnnoise_destroy() {}, _malloc: () => 0, HEAPF32: new Float32Array(4096), _rnnoise_process_frame: () => 0 }) }),
}));
const box = vi.hoisted(() => ({ open: 0 }));
function mouse(): MouseClient {
  const s = { name: "", firmware: [], online: true, connection: "Wireless", batteryPercent: 64, charging: false, dpi: 800, dpiStages: [800, 1600], dpiLimits: { min: 50, max: 26000, step: 50, maxStages: 6, countEditable: true }, pollingRateHz: 1000, pollingRates: [500, 1000, 4000], lod: null, lods: [], buttons: { "Sol tık": "Sol tık", Yan: "İleri" }, buttonOptions: ["Sol tık", "İleri", "Geri"] } as MouseState;
  return { close: async () => void box.open--, readStatus: async () => structuredClone(s), setPollingRate: async (v) => void (s.pollingRateHz = v), setDpiStages: async (l) => void (s.dpiStages = l.map((x) => x.x)), setButton: async (b, a) => void (s.buttons![b] = a) };
}
function keyboard(): KeyboardClient {
  const key = { travel: 1.2, rt: { enabled: false, press: 0.3, release: 0.3 } };
  const s = { name: "", firmware: [], connection: "Wired", online: true, matrix: [[4]], travelLimits: { min: 0.1, max: 4, step: 0.1 }, rtLimits: { min: 0.1, max: 2, step: 0.1 }, light: { modes: ["Kapalı", "Sabit", "Dalga"], mode: "Sabit", color: "#ff0000" } } as unknown as KeyboardState;
  return { close: async () => void box.open--, readStatus: async () => structuredClone(s), setLight: async (l) => void (s.light = structuredClone(l)), readKey: async () => structuredClone(key), setKeyTravel: async (_r, _c, mm) => void (key.travel = mm), setKeyRapidTrigger: async (_r, _c, rt) => void (key.rt = { ...rt }) };
}
vi.mock("../src/drivers/registry", () => ({
  resolveDriver: async (d: { category: string }) => (box.open++, d.category === "keyboard" ? { kind: "keyboard", client: keyboard() } : { kind: "mouse", client: mouse() }),
}));
fakeAudio();
const ses = (): Promise<boolean> | undefined => (window as unknown as { kokpitSes?: () => Promise<boolean> }).kokpitSes?.();
fakeDesktop({ "sound:start": async () => ((await ses()) ? null : "olmadı") });
const { vague } = await import("../src/shared/identify");
const { groupDevices } = await import("../src/shared/enumerate");
const { audioDevices, micDevices } = await import("../src/shared/audio-devices");
const { deviceFingerprint, isFingerprint } = await import("../src/shared/fingerprint");
const { embedOf } = await import("../src/shared/maker");
const { onSite } = await import("../src/shared/sites");
const { allDevices, deviceSite } = await import("../src/state/devices");
const { pickSession } = await import("../src/drivers/openmouse");
const { useHub } = await import("../src/state/hub");
const { applyKeys, applyProfile, applySetting, closeMissing, connect, snapshot } = await import("../src/state/sessions");
const { parseProfile } = await import("../src/state/profiles");
const { ensureAudio, gainsFor, setGains, setGate, startEngine } = await import("../src/sound/engine");
const { useSound } = await import("../src/sound/store");
const { gainsOf } = await import("../src/sound/modes");
const { headsetName } = await import("../src/shared/headsets");
startEngine();

type Sonuc = Record<string, string>;
const flat = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const HAM = "PASS";
/** Gerçek sürücü kitaplığında bu numaranın sürücüsü var mı ve hangi ayarları yazabiliyor? Cihaza komut gitmez. */
function surucu(u: Urun, tip: "mouse" | "keyboard"): string {
  const rep = (reportId: number, reportCount = 64) => ({ reportId, items: [{ reportSize: 8, reportCount }] });
  const all = Array.from({ length: 10 }, (_, i) => rep(i));
  const pages: [number, number][] = [...(u.sayfalar.length ? u.sayfalar : ([[0xff00, 1], [0xffff, 0], ...(tip === "keyboard" ? [[0xff60, 0x61]] : [])] as [number, number][])), [1, 2], [1, 6], [1, 0x80], [0xff01, 1], [0xff01, 2], [0xff02, 2], [0xff05, 1], [0xffa0, 1], [12, 1], [0xff13, 1]];
  const cols = pages.map(([usagePage, usage]) => ({ usagePage, usage, inputReports: all, outputReports: all, featureReports: [rep(0, 90), ...all.slice(1)], children: [] }));
  const hid = (collections: unknown[]) => ({ vendorId: u.vid, productId: u.pid, productName: u.usb, opened: false, collections, addEventListener() {}, removeEventListener() {} }) as unknown as HIDDevice;
  const s = pickSession([...cols.map((c) => hid([c])), hid(cols)], tip);
  if (!s) return "";
  const c = s.client as unknown as Record<string, unknown>;
  const can = (tip === "mouse" ? { DPI: "setDpiStages", Hz: "setPollingRate", tuş: "setButton" } : { ışık: "setLight", hassasiyet: "setKeyTravel", toplu: "writeKeys" }) as Record<string, string>;
  return `${s.kind === tip ? "" : "başka tür "}${Object.entries(can).filter(([, m]) => typeof c[m] === "function").map(([n]) => n).join("+") || "yalnız okuma"}`;
}
async function dene(u: Urun): Promise<Sonuc> {
  const r: Sonuc = {};
  const no = (step: string, ok: boolean, want: unknown, got: unknown): void => void (r[step] = ok ? (r[step] ?? HAM) : `FAIL|${String(want)}|${String(got)}`);
  const rows = sesli(u.tip) ? [sesSatiri(u)] : [];
  const list = (port: string) => {
    if (!sesli(u.tip)) return groupDevices(tak(u, port));
    const a = audioDevices(rows);
    return [...a, ...micDevices(rows, a)];
  };
  const found = list("7&1a2b");
  no("Tanıma", found.length === 1, "tek cihaz", `${found.length} cihaz`);
  const d = found[0];
  if (!d) return r;
  r.ad = d.name;
  if (d.maybe || !u.brandId) {
    no("Tanıma", !u.brandId || !!d.maybe?.includes(u.brandId) || d.maybe === undefined, u.brandId, d.maybe?.join());
    if (r.Tanıma === HAM) r.Tanıma = "SORAR";
  } else no("Tanıma", d.brandId === u.brandId, u.brandId, d.brandId);
  // Logitech ve Corsair ortak alıcısının mouse mu klavye mi olduğu numaradan bilinmez; cihaz bağlanınca kesinleşir.
  if (d.unsure && d.category !== u.tip) r.Tip = "BAĞLANINCA";
  else no("Tip", d.category === u.tip, u.tip, d.category);
  // Beklenen ad: model biliniyorsa modeli, bilinmiyorsa markayı içerir.
  const model = u.model.startsWith("(") ? "" : u.model;
  // VGN mouse'ı USB'de ATK diyebilir; beklenen, gerçek markasıyla yazılmasıdır.
  const own = !vague(u.usb) && u.usb ? (u.brandId === "vgn" ? u.usb.replace(/^ATK /, "VGN ") : u.usb) : "";
  const names = [model, own].filter(Boolean);
  const good = d.maybe ? d.name.length > 3 : names.length ? names.some((n) => flat(d.name).includes(flat(n)) || flat(n).includes(flat(d.name))) : d.name.length > 3;
  no("İsim", good && !/undefined|null/.test(d.name), names.join(" veya ") || u.marka, d.name);
  const again = list("9&ffff")[0]!;
  no("Fingerprint", again.id === d.id && again.name === d.name && isFingerprint(d.id), d.id, again.id);
  if (!sesli(u.tip)) {
    const two = groupDevices([...tak(u, "7&1", "SERI0001"), ...tak(u, "8&1", "SERI0002")]);
    no("Fingerprint", two.length === 2, "2 ayrı cihaz", two.length);
  }
  const site = deviceSite(d, undefined);
  // VIA konuşan klavyede üreticinin sayfası yoksa VIA sayfası açılır (DevicePage).
  const via = !site && u.tip === "keyboard" && u.sayfalar.some(([p, x]) => p === 0xff60 && x === 0x61);
  r.site = via ? "webview via" : site ? `${embedOf(site)} ${site.key}` : "";
  r.Üretici = via ? HAM : !site ? "–" : site.url.startsWith("https://") && onSite(site, site.url) && !onSite(site, "https://disarisi.example/") ? HAM : `FAIL|beyaz liste|${site.url}`;
  if (sesli(u.tip)) {
    sahteSes.inputs = rows;
    const dev = found;
    await ensureAudio(dev, rows as never);
    if (u.tip === "audio") {
      for (const m of ["game", "film", "music"] as const) {
        const p = await setGains(d, gainsOf(m));
        no("Ayarlar", p === null && !!useSound.getState().on && gainsFor(d).join() === gainsOf(m).join(), `${m} modu`, p ?? "mod açılmadı");
      }
      await setGains(d, gainsOf("off"));
      no("Çıkarma", useSound.getState().on === null && sahteSes.live === 0, "ses bırakıldı", sahteSes.live);
      r.sürücü = headsetName(u.vid, u.pid) || u.kaynak === "marka" ? "ses modları" : "";
    } else {
      const label = d.audioMatch ?? d.name;
      const p = await setGate(label, true);
      no("Ayarlar", p === null && useSound.getState().gate === label, "gürültü engelleme", p ?? "açılmadı");
      await setGate(label, false);
      no("Çıkarma", useSound.getState().gate === null && sahteSes.live === 0, "mikrofon bırakıldı", sahteSes.live);
      r.sürücü = "seviye+gürültü engelleme";
    }
    await ensureAudio([], []);
    r.Profil = "–";
    return r;
  }
  r.sürücü = u.kaynak === "kimlik" ? surucu(u, u.tip as "mouse" | "keyboard") : "";
  // Uygulamanın yazma hattı: yaz, geri oku, doğrula; profil kaydet, dosyaya çevir, değiştir, geri yükle.
  useHub.setState({ raw: tak(u), sessions: {}, kinds: {}, showDemo: false });
  await connect(d.id);
  const x = () => useHub.getState().sessions[d.id];
  if (site?.first) {
    r.Ayarlar = HAM;
    r.Profil = "–";
    no("Çıkarma", !x()?.client, "sayfaya bırakıldı", "açık kaldı");
    return r;
  }
  const kind = x()?.kind;
  no("Ayarlar", kind === d.category, d.category, kind);
  const before = snapshot(d.id, "Yedek");
  const file = before && parseProfile(JSON.stringify(before));
  if (kind === "mouse") {
    for (const [k, v] of [["dpi", { stages: [{ x: 400, y: 400 }, { x: 3200, y: 3200 }] }], ["polling", 4000], ["buttons", { "Sol tık": "Sol tık", Yan: "Geri" }]] as const) no("Ayarlar", await applySetting(d.id, k, v), k, JSON.stringify(x()?.outcomes));
    no("Ayarlar", x()?.status?.batteryPercent === 64, "pil 64", x()?.status?.batteryPercent);
  } else if (kind === "keyboard") {
    no("Ayarlar", await applySetting(d.id, "light", { modes: ["Kapalı", "Sabit", "Dalga"], mode: "Dalga", color: "#00ff00" }), "light", JSON.stringify(x()?.outcomes));
    no("Ayarlar", (await applyKeys(d.id, ["0:0"], { travel: 0.8 })) && x()?.keys["0:0"]?.travel === 0.8, "0.8 mm", x()?.keys["0:0"]?.travel);
  }
  const back = file && (await applyProfile(d.id, file));
  const now = snapshot(d.id, "x");
  no("Profil", !!back && !back.failed.length && JSON.stringify(now?.settings) === JSON.stringify(before?.settings) && JSON.stringify(now?.keys) === JSON.stringify(before?.keys), "yedekteki ayarlar", back?.failed.join() || "farklı");
  useHub.setState({ raw: [] });
  closeMissing(new Set(allDevices(useHub.getState()).map((q) => q.id)));
  await Promise.resolve();
  no("Çıkarma", !x() && box.open === 0, "bağlantı kapandı", box.open);
  box.open = 0;
  return r;
}
test("bütün ürünler tek tek", async () => {
  const list = urunler();
  const out: (Urun & { r: Sonuc })[] = [];
  for (const u of list) {
    let r: Sonuc;
    try {
      r = await dene(u);
    } catch (e) {
      r = { Tanıma: `FAIL|hata yok|${(e as Error).message}` };
    }
    out.push({ ...u, r });
  }
  if (process.env.RAPOR) writeFileSync(process.env.RAPOR, JSON.stringify(out));
  const bad = out.flatMap((u) => Object.entries(u.r).filter(([, v]) => v.startsWith("FAIL")).map(([k, v]) => `${u.marka} ${u.model} ${u.usb} ${u.vid.toString(16)}:${u.pid.toString(16)} ${k} ${v}`));
  console.log(out.length, "ürün,", bad.length, "FAIL");
  expect(bad).toEqual([]);
});
test("kimlik özelliği: aynı girdi aynı, farklı marka farklı sonuç verir (5000 rastgele cihaz)", () => {
  let seed = 7;
  const n = (max: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % max;
  const word = (): string => Array.from({ length: 3 + n(6) }, () => "abcdefghijklmnoprstuvyz"[n(23)]).join("");
  for (let i = 0; i < 5000; i++) {
    const usb = { vendorId: 1 + n(65535), productId: n(65536) };
    const a = { ...usb, manufacturer: word(), product: word(), path: `USB\\VID_1&PID_2\\${n(9)}&${word()}&0` };
    const b = { ...a, manufacturer: `${word()}x9` };
    expect(deviceFingerprint(a)).toBe(deviceFingerprint({ ...a, path: `USB\\VID_1&PID_2\\${n(9)}&${word()}&1` }));
    expect(deviceFingerprint(a)).not.toBe(deviceFingerprint(b));
    const s = `S${n(1e6)}K${n(1e6)}`;
    expect(deviceFingerprint({ ...a, serialNumber: s })).toBe(deviceFingerprint({ ...b, serialNumber: s }));
    expect(deviceFingerprint({ ...a, serialNumber: s })).not.toBe(deviceFingerprint({ ...a, serialNumber: `${s}7` }));
  }
});
