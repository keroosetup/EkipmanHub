import { tx } from "./dil";
import { create } from "zustand";
import { MODES, plainLabel, savedEq, saveEq, savedGate, saveGate } from "./audio";
import { BANDS, preamp } from "./eq";
import { AutoSwitch, loadAuto, saveAuto, type AutoSettings, type Match } from "./auto";
import { JACK_ID } from "./enumeration";
import type { Peripheral } from "./types";

/** Ses modları ve mikrofon susturma, uygulamanın içinde çalışır; başka program gerekmez. */
export const useSound = create<{ /** Sesin kulaklığa ulaşıp ulaşmadığı: ses çaldıkça ölçülür. */ flow: string; on: string | null; busy: boolean; problem: string | null; gate: string | null; gateBusy: boolean; talking: boolean; /** Öndeki program yüzünden geçici olarak açılan mod. */ auto: Match | null }>(() => ({ flow: "wait", auto: null, on: null, busy: false, problem: null, gate: null, gateBusy: false, talking: true }));
const set = useSound.setState, get = useSound.getState;
const flat = (g: readonly number[] | undefined) => !g || g.every((x) => x === 0);
const real = (d: MediaDeviceInfo) => d.deviceId !== "default" && d.deviceId !== "communications";
const USB = /\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i;
const hex = (n: number) => n.toString(16).padStart(4, "0");
/** Aynı kulaklık HID listesinde "3142:0a13:seri", ses listesinde "audio:3142:0a13" kimliğiyle durur; ses ayarları hep bu ortak anahtarla tutulur. */
export const soundKey = (d: Pick<Peripheral, "id" | "vendorId" | "productId">): string => (d.id === JACK_ID ? JACK_ID : `audio:${hex(d.vendorId)}:${hex(d.productId)}`);
/** Cihazın Windows'taki hoparlör veya mikrofon ucu. */
export function endpointOf(device: Pick<Peripheral, "id" | "vendorId" | "productId">, kind: "audioinput" | "audiooutput", list: readonly MediaDeviceInfo[]): MediaDeviceInfo | undefined {
  const id = `(${device.vendorId.toString(16).padStart(4, "0")}:${device.productId.toString(16).padStart(4, "0")})`;
  const jack = (d: MediaDeviceInfo) => !USB.test(d.label) && /realtek|high definition/i.test(d.label);
  const found = list.filter((d) => d.kind === kind && real(d) && (device.id === JACK_ID ? jack(d) : d.label.toLowerCase().includes(id)));
  // Oyun ve sohbet diye iki çıkışı olan kulaklıkta Windows'un şu an kullandığı seçilir.
  const now = list.find((d) => d.kind === kind && d.deviceId === "default")?.label ?? "";
  return found.find((d) => d.label && now.endsWith(d.label)) ?? found.find((d) => !/\bchat\b/i.test(d.label)) ?? found[0];
}

/* ---- Ses modu: Windows'un sesi → ekolayzer → kulaklık ---- */
let ear: AnalyserNode | null = null, ctx: AudioContext | null = null, stream: MediaStream | null = null, pre: GainNode | null = null, bands: BiquadFilterNode[] = [], sink = "", want: number[] = [], paused = false;
export function chain(c: BaseAudioContext, gains: readonly number[]): { pre: GainNode; bands: BiquadFilterNode[]; out: AudioNode } {
  const p = c.createGain(); p.gain.value = 10 ** (preamp(gains) / 20); let out: AudioNode = p;
  const list = BANDS.map((f, i) => { const b = c.createBiquadFilter(); b.type = "peaking"; b.frequency.value = f; b.Q.value = 1.41; b.gain.value = gains[i] ?? 0; out = out.connect(b); return b; });
  return { pre: p, bands: list, out };
}
function drop() { stream?.getTracks().forEach((t) => t.stop()); stream = null; void ctx?.close().catch(() => undefined); ctx = null; ear = null; pre = null; bands = []; }
/** Ana süreç, ses yolu hazır olunca bunu çağırır. */
async function capture(): Promise<boolean> {
  drop();
  try {
    const s = stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    for (const t of s.getVideoTracks()) { t.stop(); s.removeTrack(t); }
    if (!s.getAudioTracks().length) { drop(); return false; }
    const c = ctx = new AudioContext({ latencyHint: "interactive" }) as AudioContext & { setSinkId(id: string): Promise<void> }, e = chain(c, want); pre = e.pre; bands = e.bands;
    // Kulaklık açılamazsa ses başka bir çıkışa kaymasın: mod kapanır, Windows eski haline döner.
    await c.setSinkId(sink); c.addEventListener("error", () => { if (ctx === c) void halt(true, tx("Kulaklığa ses verilemedi, ses modu kapandı. Modu yeniden seç.")); });
    const from = c.createMediaStreamSource(s); from.connect(e.pre); ear = c.createAnalyser(); ear.fftSize = 32768; from.connect(ear); e.out.connect(c.destination); await c.resume();
    s.getAudioTracks()[0]!.onended = () => { if (stream === s) void halt(true, tx("Windows ses akışını kesti. Modu yeniden seç.")); };
    return true;
  } catch { drop(); return false; }
}
async function halt(restore: boolean, problem: string | null = null) { drop(); if (problem) paused = true; set({ on: null, problem }); await window.uph?.soundStop(restore); }

let line: Promise<unknown> = Promise.resolve();
const serial = <T,>(job: () => Promise<T>): Promise<T> => { const n = line.then(job, job); line = n.catch(() => undefined); return n; };
async function begin(device: Pick<Peripheral, "id" | "vendorId" | "productId">, gains: number[]): Promise<string | null> {
  const out = endpointOf(device, "audiooutput", await navigator.mediaDevices.enumerateDevices()); if (!out) return tx("Bu kulaklık şu an takılı değil.");
  if (get().on) await halt(true);
  want = gains; sink = out.deviceId; set({ busy: true, problem: null });
  const problem = window.uph ? await window.uph.soundStart(plainLabel(out.label)).catch(() => tx("Ses modu başlatılamadı.")) : tx("Ses modları yalnızca masaüstü programında çalışır.");
  set({ busy: false, on: problem ? null : soundKey(device), problem }); if (problem) { drop(); paused = true; }
  return problem;
}
function ramp(gains: number[]) { if (!ctx || !pre) return; want = gains; const t = ctx.currentTime; pre.gain.setTargetAtTime(10 ** (preamp(gains) / 20), t, 0.03); bands.forEach((b, i) => b.gain.setTargetAtTime(gains[i] ?? 0, t, 0.03)); }
/** Bütün Windows seslerine uygulanır. Hepsi sıfırsa mod kapanır ve ses doğrudan kulaklığa döner. */
export const setGains = (device: Peripheral, gains: number[]): Promise<string | null> => serial(async () => {
  paused = false; forced = null; set({ auto: null }); const key = soundKey(device);
  if (flat(gains)) { saveEq(key, gains); if (get().on === key) await halt(true); set({ problem: null }); return null; }
  if (get().on === key && ctx && pre) { ramp(gains); saveEq(key, gains); return null; }
  const problem = await begin(device, gains); if (!problem) saveEq(key, gains); return problem;
});
export const modeOf = (gains: readonly number[]) => MODES.find((m) => m.gains.every((g, i) => g === gains[i]))?.id;

/* ---- Programa göre mod: kullanıcının kendi seçimi kayıtlı kalır, program kapanınca ona dönülür ---- */
let forced: number[] | null = null, heads: Peripheral[] = []; const pilot = new AutoSwitch();
const wanted = (d: Peripheral): number[] => forced ?? savedEq()[soundKey(d)]?.gains ?? [];
function target(list: readonly MediaDeviceInfo[]): Peripheral | undefined {
  const now = list.find((d) => d.kind === "audiooutput" && d.deviceId === "default")?.label ?? "";
  return heads.find((d) => soundKey(d) === get().on) ?? heads.find((d) => !flat(savedEq()[soundKey(d)]?.gains)) ?? heads.find((d) => { const l = endpointOf(d, "audiooutput", list)?.label; return !!l && now.endsWith(l); }) ?? heads.find((d) => d.id !== JACK_ID) ?? heads[0];
}
const applyAuto = (hit: Match | null) => serial(async () => {
  const device = target(await navigator.mediaDevices.enumerateDevices()); forced = hit ? [...MODES.find((m) => m.id === hit.mode)!.gains] : null; paused = false; set({ auto: hit });
  if (!device) return; const gains = wanted(device), key = soundKey(device);
  if (flat(gains)) { if (get().on) await halt(true); return; }
  if (get().on === key && ctx) return ramp(gains);
  await begin(device, gains);
});
export const useAuto = create<AutoSettings>(() => (typeof localStorage === "undefined" ? { on: false, rules: [] } : loadAuto()));
export function setAutoRules(change: Partial<AutoSettings>) {
  const v = { ...useAuto.getState(), ...change }; saveAuto(v); useAuto.setState(v); if (change.on == null) return;
  void window.uph?.watchFront(v.on); if (!v.on) { pilot.reset(); if (get().auto) void applyAuto(null); }
}

/** Dil değişince sayfa yeniden yüklenir; önce ses yolu eski haline alınır, açılışta kayıtlı ayar kendiliğinden sürer. */
export const rest = () => serial(async () => { void window.uph?.watchFront(false); if (get().on) await halt(true); if (get().gate) await gateOff(); });

/* ---- Mikrofon: konuşma yokken kısılır ---- */
export const FRAME = 480, CUT = 24;
/** Konuşma olasılığından mikrofonun açık kalıp kalmayacağına karar verir. Her çağrı 10 ms ses içindir. */
export class TalkGate {
  open = true; private hits = 0; private quiet = 0; private wait = 0;
  /** true: durum değişti. */
  feed(speech: number): boolean {
    if (this.wait > 0) { this.wait--; return false; }
    if (speech > 0.6) { this.hits++; this.quiet = 0; } else { this.hits = 0; this.quiet++; }
    if (!this.open && this.hits >= 2) { this.open = true; return true; }
    // Cümle aralarında kapanmasın; kısma anındaki ses sıçraması konuşma sanılmasın.
    if (this.open && this.quiet >= 70) { this.open = false; this.hits = 0; this.wait = 12; return true; }
    return false;
  }
}
let closeGate: (() => void) | null = null;
async function gateOff() { closeGate?.(); closeGate = null; set({ gate: null, talking: true }); await window.uph?.gate(null); }
async function gateOn(name: string): Promise<string | null> {
  if (get().gate) await gateOff(); set({ gateBusy: true });
  let input: MediaStream | null = null, c: AudioContext | null = null;
  try {
    const id = (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === "audioinput" && real(d) && plainLabel(d.label) === name)?.deviceId; if (!id) return tx("Bu mikrofon şu an takılı değil.");
    const make = (await import("../vendor/rnnoise.js")).default, rn = await make().ready, st = rn._rnnoise_create(), at = rn._malloc(FRAME * 4);
    input = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, noiseSuppression: false, echoCancellation: false, autoGainControl: false } });
    if (!(await window.uph?.gate(name))) { input.getTracks().forEach((t) => t.stop()); return tx("Windows bu mikrofonun düzeyini değiştirmeye izin vermedi."); }
    c = new AudioContext({ sampleRate: 48000, sinkId: { type: "none" } } as unknown as AudioContextOptions); const node = c.createScriptProcessor(512, 1, 1), g = new TalkGate(), keep = new Float32Array(FRAME); let n = 0, boost = 1, dead = false;
    node.onaudioprocess = (e) => { if (dead) return; for (const v of e.inputBuffer.getChannelData(0)) { keep[n++] = v * 32768 * boost; if (n < FRAME) continue; n = 0; rn.HEAPF32.set(keep, at >> 2);
      if (g.feed(rn._rnnoise_process_frame(st, at, at))) { const open = g.open; set({ talking: open }); if (open) boost = 1; void window.uph?.cut(open ? 0 : CUT).then((db) => { if (!g.open) boost = 10 ** ((db ?? 0) / 20); }); } } };
    c.createMediaStreamSource(input).connect(node); node.connect(c.destination); await c.resume();
    const s = input, k = c; closeGate = () => { dead = true; s.getTracks().forEach((t) => t.stop()); void k.close(); rn._rnnoise_destroy(st); }; set({ gate: name, talking: true }); return null;
  } catch (e) { input?.getTracks().forEach((t) => t.stop()); void c?.close(); await window.uph?.gate(null); return e instanceof Error && e.name === "NotAllowedError" ? tx("Windows mikrofon izni vermiyor. Ayarlar, Gizlilik, Mikrofon bölümünden masaüstü uygulamalarına izin ver.") : tx("Gürültü engelleme başlatılamadı."); } finally { set({ gateBusy: false }); }
}
export const setGate = (name: string, on: boolean): Promise<string | null> => serial(async () => { if (!on) { saveGate(null); await gateOff(); return null; } const p = await gateOn(name); if (!p) saveGate(name); return p; });

/* ---- Açılışta ve tak-çıkarda kayıtlı ayarı sürdürür ---- */
export function ensureAudio(devices: readonly Peripheral[], list: readonly MediaDeviceInfo[]) {
  void serial(async () => {
    heads = devices.filter((d) => d.category === "audio"); const on = get().on;
    if (on && !heads.some((d) => soundKey(d) === on)) { await halt(true); paused = false; }
    if (!heads.length) paused = false;
    const next = forced ? target(list) : heads.find((d) => !flat(savedEq()[soundKey(d)]?.gains));
    if (!get().on && next && !paused && !flat(wanted(next))) await begin(next, wanted(next));
    const mic = savedGate(), there = !!mic && list.some((d) => d.kind === "audioinput" && real(d) && plainLabel(d.label) === mic);
    if (get().gate && !there) await gateOff(); else if (mic && there && get().gate !== mic) await gateOn(mic);
  });
}
export function startEngine() {
  (window as unknown as { kokpitSes: () => Promise<boolean> }).kokpitSes = capture;
  // Son yarım saniyede Windows'tan gerçekten ses geldi mi?
  (window as unknown as { kokpitDinle: () => boolean }).kokpitDinle = () => { if (!ear) return true; const v = new Float32Array(ear.fftSize); ear.getFloatTimeDomainData(v); return v.some((x) => Math.abs(x) > 1e-4); };
  window.uph?.onFront((app) => { const hit = pilot.feed(app, Date.now(), useAuto.getState().rules); if (hit !== undefined) void applyAuto(hit); });
  if (useAuto.getState().on) void window.uph?.watchFront(true);
  window.uph?.onSoundInfo((flow) => set({ flow }));
  window.uph?.onSoundEnd((silent) => void serial(() => silent ? halt(true, tx("Bu bilgisayarın ses sürücüsü ses modunda sesi kesiyor. Mod kapatıldı, sesin eski haline alındı.")) : halt(false, tx("Windows'ta başka bir ses çıkışı seçildiği için ses modu durdu. Yeniden açmak için modu seç."))));
}
