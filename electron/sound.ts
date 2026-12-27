import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { basicLine, parseBasic } from "../src/core/basic";

/* Windows ses ayarları için küçük yardımcı (Core Audio). Komut metni sabittir; adlar borudan base64 olarak gider.
   Uygulama kapanır veya çökerse boru kopar ve yardımcı, değiştirdiği her şeyi (varsayılan çıkış, mikrofon düzeyi) eski haline alır. */
const CS = `
using System; using System.IO; using System.IO.Pipes; using System.Text; using System.Globalization; using System.Diagnostics; using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumr {}
[ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")] class Policy {}
[ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IPolicy { [PreserveSig] int A(); [PreserveSig] int B(); [PreserveSig] int C(); [PreserveSig] int D(); [PreserveSig] int E(); [PreserveSig] int F(); [PreserveSig] int G(); [PreserveSig] int H(); [PreserveSig] int I(); [PreserveSig] int J(); [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role); }
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IEnumr { [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IColl c); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDev d); [PreserveSig] int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IDev d); }
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IColl { [PreserveSig] int GetCount(out int n); [PreserveSig] int Item(int i, out IDev d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDev { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); [PreserveSig] int OpenPropertyStore(int access, out IStore s); [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); }
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IStore { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetAt(int i, out Key k); [PreserveSig] int GetValue(ref Key k, out Var v); }
[StructLayout(LayoutKind.Sequential)] struct Key { public Guid f; public int p; }
[StructLayout(LayoutKind.Sequential)] struct Var { public short t; public short a; public short b; public short c; public IntPtr v; public IntPtr w; }
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVol { [PreserveSig] int R(IntPtr n); [PreserveSig] int U(IntPtr n); [PreserveSig] int Ch(out int n); [PreserveSig] int SetDb(float f, IntPtr g); [PreserveSig] int SetScalar(float f, IntPtr g); [PreserveSig] int GetDb(out float f); [PreserveSig] int GetScalar(out float f); [PreserveSig] int SCh(int i, float f, IntPtr g); [PreserveSig] int SChS(int i, float f, IntPtr g); [PreserveSig] int GCh(int i, out float f); [PreserveSig] int GChS(int i, out float f); [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, IntPtr g); [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m); [PreserveSig] int St(out int a, out int b); [PreserveSig] int Up(IntPtr g); [PreserveSig] int Dn(IntPtr g); [PreserveSig] int Hw(out int m); [PreserveSig] int Range(out float lo, out float hi, out float step); }
[ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMeter { [PreserveSig] int GetPeakValue(out float v); }
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISes { [PreserveSig] int A(); [PreserveSig] int B(); [PreserveSig] int GetSessionEnumerator(out ISesList l); }
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISesList { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
public static class EkipmanHub {
  static IMeter meter = null, headMeter = null; static string sesId = null;
  /* Programların kendi ses düzeyi: çıkış susturulmuş olsa da gerçek değeri gösterir. */
  static float Apps2() { float top = 0; try { IDev d; if (sesId == null || En().GetDevice(sesId, out d) != 0) return 0; Guid g = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"); object o; if (d.Activate(ref g, 23, IntPtr.Zero, out o) != 0) return 0; ISesList l; if (((ISes)o).GetSessionEnumerator(out l) != 0) return 0; int n; l.GetCount(out n); for (int i = 0; i < n; i++) { object s; float v; if (l.GetSession(i, out s) != 0) continue; IMeter m = s as IMeter; if (m != null && m.GetPeakValue(out v) == 0 && v > top) top = v; } } catch (Exception) { } return top; }
  static IMeter Meter(string id) { try { IDev d; if (En().GetDevice(id, out d) != 0) return null; Guid g = new Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"); object o; return d.Activate(ref g, 23, IntPtr.Zero, out o) == 0 ? (IMeter)o : null; } catch (Exception) { return null; } }
  static float One(IMeter m) { try { float v; if (m != null && m.GetPeakValue(out v) == 0) return v; } catch (Exception) { } return 0; }
  static string Peak() { return Math.Max(One(meter), Apps2()).ToString("0.0000", I) + ";" + One(headMeter).ToString("0.0000", I); }
  static string back = null, carId = null; static IVol car = null, head = null; static float carVol = 0, last = 0; static bool carMute = false; static string gateName = null; static IVol gate = null; static float gateDb = 0, gateLo = -96; static CultureInfo I = CultureInfo.InvariantCulture;
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)] static extern bool SpiGet(uint a, uint u, ref int v, uint f);
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)] static extern bool SpiArr(uint a, uint u, int[] v, uint f);
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)] static extern bool SpiSet(uint a, uint u, IntPtr v, uint f);
  [DllImport("user32.dll")] static extern uint GetDoubleClickTime();
  static string Input(string[] a) {
    if (a.Length == 3) { int n = int.Parse(a[2]); bool ok = false; IntPtr z = IntPtr.Zero;
      if (a[1] == "speed" && n >= 1 && n <= 20) ok = SpiSet(0x71, 0, new IntPtr(n), 3);
      if (a[1] == "accel") ok = SpiArr(4, 0, n == 1 ? new int[] { 6, 10, 1 } : new int[] { 0, 0, 0 }, 3);
      if (a[1] == "lines" && n >= 1 && n <= 20) ok = SpiSet(0x69, (uint)n, z, 3);
      if (a[1] == "double" && n >= 200 && n <= 900) ok = SpiSet(0x20, (uint)n, z, 3);
      if (a[1] == "delay" && n >= 0 && n <= 3) ok = SpiSet(0x17, (uint)n, z, 3);
      if (a[1] == "rate" && n >= 0 && n <= 31) ok = SpiSet(0x0B, (uint)n, z, 3);
      if (!ok) return "err"; }
    int speed = 0, lines = 0, delay = 0, rate = 0; int[] m = new int[3];
    if (!SpiGet(0x70, 0, ref speed, 0) || !SpiArr(3, 0, m, 0) || !SpiGet(0x68, 0, ref lines, 0) || !SpiGet(0x16, 0, ref delay, 0) || !SpiGet(0x0A, 0, ref rate, 0)) return "err";
    return "ok;" + speed + ";" + (m[2] != 0 ? "1" : "0") + ";" + lines + ";" + GetDoubleClickTime() + ";" + delay + ";" + rate; }
  static string Front() { uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid); if (pid == 0) return "none"; using (Process p = Process.GetProcessById((int)pid)) return "ok;" + B(p.ProcessName); }
  static string Apps() { StringBuilder b = new StringBuilder("ok"); foreach (Process p in Process.GetProcesses()) { try { if (p.MainWindowHandle != IntPtr.Zero && p.MainWindowTitle != "") b.Append("|" + B(p.ProcessName) + ";" + B(p.MainWindowTitle)); } catch (Exception) { } p.Dispose(); } return b.ToString(); }
  static IEnumr En() { return (IEnumr)(object)new Enumr(); }
  static string U(string s) { return Encoding.UTF8.GetString(Convert.FromBase64String(s)); }
  static string B(string s) { return Convert.ToBase64String(Encoding.UTF8.GetBytes(s)); }
  static string Name(IDev d) { IStore s; if (d.OpenPropertyStore(0, out s) != 0) return ""; Key k = new Key(); k.f = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"); k.p = 14; Var v; if (s.GetValue(ref k, out v) != 0 || v.v == IntPtr.Zero) return ""; return Marshal.PtrToStringUni(v.v); }
  static string Id(IDev d) { string s; d.GetId(out s); return s; }
  static string Def(int flow) { IDev d; return En().GetDefaultAudioEndpoint(flow, 1, out d) == 0 ? Id(d) : ""; }
  static string List(int flow) { IColl c; if (En().EnumAudioEndpoints(flow, 1, out c) != 0) return "err"; int n; c.GetCount(out n); string def = Def(flow); StringBuilder b = new StringBuilder("ok"); for (int i = 0; i < n; i++) { IDev d; c.Item(i, out d); string id = Id(d); b.Append("|" + B(id) + ";" + B(Name(d)) + ";" + (id == def ? "1" : "0")); } return b.ToString(); }
  static IVol Open(IDev d) { Guid g = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A"); object o; return d.Activate(ref g, 23, IntPtr.Zero, out o) == 0 ? (IVol)o : null; }
  static IVol ById(string id) { IDev d; return En().GetDevice(id, out d) == 0 ? Open(d) : null; }
  static IVol Vol(string name) { IColl c; En().EnumAudioEndpoints(1, 1, out c); int n; c.GetCount(out n); for (int i = 0; i < n; i++) { IDev d; c.Item(i, out d); if (Name(d) == name) return Open(d); } return null; }
  static bool SetDef(string id) { IPolicy p = (IPolicy)(object)new Policy(); bool ok = true; for (int r = 0; r < 2; r++) if (p.SetDefaultEndpoint(id, r) != 0) ok = false; return ok; }
  static string Do(string[] a) {
    if (a[0] == "front") return Front(); if (a[0] == "apps") return Apps(); if (a[0] == "input") return Input(a);
    if (a[0] == "list") return List(int.Parse(a[1]));
    if (a[0] == "mic") { IVol v = Vol(U(a[1])); bool gated = gate != null && gateName == U(a[1]); if (gated) gate.SetDb(gateDb, IntPtr.Zero); if (v == null) return "missing"; if (a[2] != "") v.SetScalar(int.Parse(a[2]) / 100f, IntPtr.Zero); if (a[3] != "") v.SetMute(a[3] == "1", IntPtr.Zero); float x; bool m; v.GetScalar(out x); v.GetMute(out m); if (gated) gate.GetDb(out gateDb); return ((int)Math.Round(x * 100)).ToString() + ";" + (m ? "1" : "0"); }
    if (a[0] == "route") { Unroute(true); IVol c = ById(U(a[1])), h = ById(U(a[2])); if (c == null || h == null) return "missing"; c.GetScalar(out carVol); c.GetMute(out carMute); float hv; h.GetScalar(out hv); h.SetMute(false, IntPtr.Zero); meter = Meter(U(a[1])); headMeter = Meter(U(a[2])); sesId = U(a[1]);
      car = c; head = h; carId = U(a[1]); back = U(a[3]); c.SetScalar(hv, IntPtr.Zero); c.SetMute(true, IntPtr.Zero); c.GetScalar(out last); if (!SetDef(carId)) { Unroute(true); return "err"; } return "ok;" + ((int)Math.Round(carVol * 100)).ToString() + ";" + (carMute ? "1" : "0"); }
    if (a[0] == "sync") { if (car == null) return "off"; if (Def(0) != carId) return "changed"; float v; bool m; if (car.GetScalar(out v) != 0) return "changed"; car.GetMute(out m);
      if (Math.Abs(v - last) > 0.002f) { last = v; if (head.SetScalar(v, IntPtr.Zero) != 0) return "changed"; head.SetMute(false, IntPtr.Zero); if (!m) car.SetMute(true, IntPtr.Zero); } else if (!m) { car.SetMute(true, IntPtr.Zero); head.SetMute(false, IntPtr.Zero); } return "ok;" + Peak(); }
    if (a[0] == "unroute") { Unroute(a[1] == "1"); return "ok"; }
    if (a[0] == "fix") { if (Def(1) == U(a[1])) SetDef(U(a[4])); IVol c = ById(U(a[1])); if (c != null) { c.SetScalar(int.Parse(a[2]) / 100f, IntPtr.Zero); c.SetMute(a[3] == "1", IntPtr.Zero); } return "ok"; }
    if (a[0] == "gate") { Ungate(); gateName = U(a[1]); gate = Vol(gateName); if (gate == null) return "missing"; float hi, st; gate.GetDb(out gateDb); gate.Range(out gateLo, out hi, out st); return "ok;" + gateDb.ToString(I) + ";" + gateLo.ToString(I); }
    if (a[0] == "cut") { if (gate == null) return "missing"; float cut = float.Parse(a[1], I); gate.SetDb(Math.Max(gateLo, gateDb - cut), IntPtr.Zero); return "ok;" + (gateDb - Math.Max(gateLo, gateDb - cut)).ToString(I); }
    if (a[0] == "ungate") { Ungate(); return "ok"; }
    return "err"; }
  static void Unroute(bool def) { if (car == null) return; if (def && back != null) { SetDef(back); System.Threading.Thread.Sleep(200); } car.SetScalar(carVol, IntPtr.Zero); car.SetMute(carMute, IntPtr.Zero); car = null; head = null; back = null; carId = null; meter = null; headMeter = null; sesId = null; }
  static void Ungate() { if (gate != null) { gate.SetDb(gateDb, IntPtr.Zero); gate = null; } }
  public static void Run(string pipe) { NamedPipeClientStream p = new NamedPipeClientStream(".", pipe, PipeDirection.InOut); p.Connect(10000); StreamReader r = new StreamReader(p); StreamWriter w = new StreamWriter(p); w.AutoFlush = true; w.NewLine = "\\n";
    try { w.WriteLine("ready"); string l; while ((l = r.ReadLine()) != null) { string o; try { o = Do(l.Split('|')); } catch (Exception e) { o = "err;" + e.GetType().Name; } w.WriteLine(o); } } catch (IOException) { }
    try { Ungate(); } catch (Exception) { } try { Unroute(true); } catch (Exception) { } } }`;
export const helperScript = `param([string]$pipe)
$ErrorActionPreference='Stop'
Add-Type -IgnoreWarnings -ReferencedAssemblies System.Core -TypeDefinition @'
${CS}
'@
[EkipmanHub]::Run($pipe)
`;
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64"), un = (s: string) => Buffer.from(s, "base64").toString("utf8");

export interface Endpoint { id: string; name: string; isDefault: boolean }
export const parseList = (line: string): Endpoint[] => { const p = line.split("|"); return p[0] === "ok" ? p.slice(1).map((x) => { const [id, name, d] = x.split(";"); return { id: un(id ?? ""), name: un(name ?? ""), isDefault: d === "1" }; }) : []; };
export interface MicState { volume: number; muted: boolean }
export const parseMic = (out: string): MicState | null => { const m = /^(\d{1,3});([01])$/.exec(out.trim()); return m ? { volume: Math.min(100, Number(m[1])), muted: m[2] === "1" } : null; };

/** Sesin geçici olarak uğrayacağı çıkış: kulaklığın kendisi olamaz; ekran çıkışları monitör kapanınca kaybolduğu için sona kalır. */
export function pickCarrier(list: readonly Endpoint[], headset: string): Endpoint | null {
  const score = (e: Endpoint) => (/bluetooth|hands-free|airpods|buds/i.test(e.name) ? 3 : /hdmi|displayport|nvidia|amd|intel.*display|monit/i.test(e.name) ? 2 : /realtek|high definition|hoparl|speaker/i.test(e.name) ? 0 : 1);
  return [...list].filter((e) => e.id !== headset).sort((a, b) => score(a) - score(b))[0] ?? null;
}

export const parseFront = (line: string): string | null => { const m = /^ok;(\S+)$/.exec(line.trim()); return m ? un(m[1]!) : null; };
export const parseApps = (line: string): { app: string; title: string }[] => { const p = line.split("|"); return p[0] === "ok" ? p.slice(1).map((x) => { const [a, t] = x.split(";"); return { app: un(a ?? ""), title: un(t ?? "") }; }).filter((x) => x.app) : []; };

type Launch = (pipe: string) => ChildProcess | null;
/** Betik, uygulamanın kendi klasörüne yazılır ve gizli pencerede çalışır. */
const powershell = (dir: string): Launch => (pipe) => {
  if (process.platform !== "win32") return null;
  mkdirSync(dir, { recursive: true }); const file = path.join(dir, "ses-yardimcisi.ps1"); writeFileSync(file, helperScript, "utf8");
  return spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", file, pipe], { windowsHide: true, stdio: "ignore" });
};

export function createSound(dir: string, launch: Launch = powershell(dir)) {
  let link: Promise<Socket> | null = null, server: Server | null = null, sock: Socket | null = null, buffer = ""; const waiting: ((line: string) => void)[] = [];
  const reset = () => { link = null; sock = null; server?.close(); server = null; buffer = ""; for (const w of waiting.splice(0)) w("err"); };
  const connect = () => (link ??= new Promise<Socket>((ok, bad) => {
    const name = `kokpit-${randomUUID()}`, s = (server = createServer()), fail = (why: string) => { clearTimeout(timer); reset(); bad(new Error(why)); }, timer = setTimeout(() => fail("Windows ses yardımcısı başlamadı."), 25000);
    s.once("connection", (c) => { s.close(); c.setEncoding("utf8"); c.on("error", reset); c.on("close", reset); let ready = false;
      c.on("data", (d: string) => { buffer += d; for (let i = buffer.indexOf("\n"); i >= 0; i = buffer.indexOf("\n")) { const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1); if (!ready) { ready = true; clearTimeout(timer); sock = c; ok(c); } else waiting.shift()?.(line); } }); });
    s.on("error", () => fail("Windows ses yardımcısı başlamadı."));
    s.listen(process.platform === "win32" ? `\\\\.\\pipe\\${name}` : path.join(tmpdir(), name), () => { const p = launch(name); if (!p) return fail("Ses ayarları yalnızca Windows'ta çalışır."); p.on("error", () => fail("Windows PowerShell açılamadı.")); p.on("exit", () => { if (!sock) fail("Windows ses yardımcısı başlamadı."); }); });
  }));
  const ask = async (line: string): Promise<string> => { try { const c = await connect(); return await new Promise((done) => { waiting.push(done); c.write(`${line}\n`); }); } catch { return "err"; } };
  let peak = 0, reach = 0; const file = path.join(dir, "ses-geri-al.json");
  const note = async (change: Record<string, unknown>) => { let old = {}; try { old = JSON.parse(await readFile(file, "utf8")); } catch { /* kayıt yok */ } const next = Object.fromEntries(Object.entries({ ...old, ...change }).filter(([, v]) => v != null)); if (Object.keys(next).length) { await mkdir(dir, { recursive: true }); await writeFile(file, JSON.stringify(next)); } else await rm(file, { force: true }); };
  const api = {
    /** Öndeki pencerenin program adı. Programın kendisine dokunulmaz. */
    front: async () => parseFront(await ask("front")),
    apps: async () => parseApps(await ask("apps")),
    /** Windows'un klavye ve mouse ayarları; ad verilirse önce yazar, sonra hepsini geri okur. */
    basic: async (key?: unknown, value?: unknown) => { const line = basicLine(key, value); return line ? parseBasic(await ask(line)) : null; },
    outputs: async () => parseList(await ask("list|0")),
    async mic(name: unknown, change?: { volume?: unknown; muted?: unknown }): Promise<MicState | null> {
      if (typeof name !== "string" || !name) return null;
      const v = Number(change?.volume), vol = change?.volume != null && Number.isFinite(v) ? String(Math.max(0, Math.min(100, Math.round(v)))) : "", mute = typeof change?.muted === "boolean" ? (change.muted ? "1" : "0") : "";
      return parseMic(await ask(`mic|${b64(name)}|${vol}|${mute}`));
    },
    /** Windows sesini geçici çıkışa alır. Sorun yoksa null, varsa kullanıcıya gösterilecek cümle döner. */
    async route(headset: string): Promise<string | null> {
      const list = await api.outputs(), head = list.find((e) => e.name === headset), back = list.find((e) => e.isDefault);
      if (!list.length) return "Windows ses ayarlarına ulaşılamadı.";
      if (!head) return "Bu kulaklık Windows ses listesinde görünmüyor. Çıkarıp yeniden tak.";
      const via = pickCarrier(list, head.id); if (!via) return "Ses modları için bilgisayarda kulaklıktan başka bir ses çıkışı daha açık olmalı (hoparlör girişi veya monitör sesi). Windows ses ayarlarından birini etkinleştir.";
      const home = back && back.id !== via.id ? back.id : head.id, m = /^ok;(\d+);([01])$/.exec(await ask(`route|${b64(via.id)}|${b64(head.id)}|${b64(home)}`));
      if (!m) return "Windows ses çıkışını değiştirmeye izin vermedi.";
      await note({ route: { via: via.id, vol: Number(m[1]), mute: m[2], home } }); return null;
    },
    /** false: kullanıcı Windows'tan başka çıkış seçti veya kulaklık çıktı. */
    sync: async () => { const m = /^ok(?:;([\d.]+)(?:;([\d.]+))?)?$/.exec(await ask("sync")); peak = Number(m?.[1] ?? 0); reach = Number(m?.[2] ?? 0); return !!m; },
    /** Son bakışta Windows'ta çalan sesin düzeyi, 0-1. */
    peak: () => peak,
    /** Kulaklığın çıkışından geçen sesin düzeyi, 0-1. */
    reach: () => reach,
    async unroute(restore = true) { if (sock) await ask(`unroute|${restore ? 1 : 0}`); await note({ route: null }); },
    async gate(name: string): Promise<boolean> { const now = await api.mic(name); if (!now) return false; await note({ gate: { name, volume: now.volume } }); return (await ask(`gate|${b64(name)}`)).startsWith("ok"); },
    /** Mikrofonu kısar; gerçekte kaç dB kısıldığını döndürür. */
    cut: async (db: number) => { const m = /^ok;([\d.]+)$/.exec(await ask(`cut|${Math.max(0, Math.min(40, Number(db) || 0))}`)); return m ? Number(m[1]) : null; },
    async ungate() { if (sock) await ask("ungate"); await note({ gate: null }); },
    /** Bilgisayar bir önceki seferde aniden kapandıysa yarım kalan değişiklikleri geri alır. */
    async repair() { try { if (!(await readFile(file, "utf8"))) return; /* Yardımcı açılamadıysa kayıt durur, bir sonraki açılışta yeniden denenir. */ if ((await ask("list|0")) === "err") return; const old = JSON.parse(await readFile(file, "utf8")) as { route?: { via: string; vol: number; mute: string; home: string }; gate?: { name: string; volume: number } }; if (old.route) await ask(`fix|${b64(old.route.via)}|${old.route.vol}|${old.route.mute}|${b64(old.route.home)}`); if (old.gate) await api.mic(old.gate.name, { volume: old.gate.volume }); await rm(file, { force: true }); } catch { /* düzeltilecek bir şey yok */ } },
  };
  return api;
}
