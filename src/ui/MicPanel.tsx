import { tx } from "../core/dil";
import { useEffect, useRef, useState } from "react";
import { plainLabel } from "../core/audio";
import { setGate, useSound } from "../core/engine";
import { notify, useHub } from "../core/store";
import { OnOff, Row, Slider } from "./parts";

/** Mikrofon ayarları: Windows'taki ses düzeyi ve sessiz, gürültü engelleme ve kayıt denemesi. label Windows'taki tam addır. */
export function MicPanel({ label }: { label: string }) {
  const name = plainLabel(label), gate = useSound((s) => s.gate === name), gateBusy = useSound((s) => s.gateBusy), talking = useSound((s) => s.talking);
  const [sys, setSys] = useState<{ volume: number; muted: boolean } | null | undefined>(undefined), [busy, setBusy] = useState(false);
  const [level, setLevel] = useState(0), [test, setTest] = useState<"" | "live" | "rec" | "play">(""), [error, setError] = useState(""), stop = useRef<() => void>(() => {});
  useEffect(() => { void window.uph?.mic(name).then(setSys).catch(() => setSys(null)); return () => stop.current(); }, [name]);
  const set = async (change: { volume?: number; muted?: boolean }) => { setBusy(true); const got = await window.uph?.mic(name, change).catch(() => null) ?? null; setBusy(false); if (!got) return notify(tx("Windows bu mikrofonun ayarını değiştirmedi."), "bad"); setSys(got); if (change.muted != null) notify(got.muted ? tx("Mikrofon kapatıldı.") : tx("Mikrofon açıldı.")); };
  const open = async () => {
    const list = await navigator.mediaDevices.enumerateDevices(), id = list.find((d) => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications" && plainLabel(d.label) === name)?.deviceId;
    if (!id) throw new Error(tx("Bu mikrofon şu an takılı değil."));
    return navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, noiseSuppression: false, echoCancellation: false, autoGainControl: false } });
  };
  const fail = (e: unknown) => { stop.current(); setError(e instanceof Error && e.name === "NotAllowedError" ? tx("Windows mikrofon izni vermiyor. Ayarlar, Gizlilik, Mikrofon bölümünden masaüstü uygulamalarına izin ver.") : e instanceof Error ? e.message : tx("Mikrofon açılamadı.")); };
  const meter = async (record: boolean) => {
    stop.current(); setError("");
    try {
      const stream = await open(), ctx = new AudioContext(), a = ctx.createAnalyser(), buf = new Float32Array(1024); a.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(a);
      const timer = setInterval(() => { a.getFloatTimeDomainData(buf); let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v)); setLevel(Math.min(100, Math.max(0, (20 * Math.log10(peak + 1e-6) + 60) / 0.6))); }, 60);
      let cut: ReturnType<typeof setTimeout> | undefined, dead = false;
      stop.current = () => { if (dead) return; dead = true; clearInterval(timer); clearTimeout(cut); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); setLevel(0); setTest(""); stop.current = () => {}; };
      setTest(record ? "rec" : "live"); if (!record) return;
      const rec = new MediaRecorder(stream), parts: Blob[] = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.onstop = async () => { if (dead) return; stop.current(); const out = new AudioContext(), src = out.createBufferSource(); try { src.buffer = await out.decodeAudioData(await new Blob(parts).arrayBuffer()); } catch { void out.close(); return setError(tx("Kayıt çalınamadı. Yeniden dene.")); } src.connect(out.destination); setTest("play"); src.onended = () => stop.current(); stop.current = () => { stop.current = () => {}; void out.close(); setTest(""); }; src.start(); };
      rec.start(); cut = setTimeout(() => rec.stop(), 5000);
    } catch (e) { fail(e); }
  };
  const suppress = async (on: boolean) => { const problem = await setGate(name, on); notify(problem ?? (on ? tx("Gürültü engelleme açıldı.") : tx("Gürültü engelleme kapatıldı.")), problem ? "bad" : "ok"); };
  return (
    <>
      <Row label={tx("Mikrofon")} help={tx("Kapatınca bütün programlarda sesin gitmez.")}>{sys === undefined ? <p className="text-dim">{tx("Okunuyor…")}</p> : sys === null ? <p className="text-dim">{tx("Windows'tan okunamadı. Mikrofonu çıkarıp yeniden tak.")}</p> : <OnOff label={tx("Mikrofon")} value={!sys.muted} onPick={(v) => { if (!busy) void set({ muted: !v }); }} />}</Row>
      {sys && <Row label={tx("Ses düzeyi")} help={tx("Konuşurken aşağıdaki çubuk sona dayanmasın.")}><Slider key={sys.volume} label={tx("Mikrofon ses düzeyi")} value={sys.volume} min={0} max={100} step={1} unit="%" onCommit={(volume) => void set({ volume })} /></Row>}
      <Row label={tx("Gürültü engelleme")} help={tx("Sen konuşmazken mikrofonu kısar: fan, klavye ve oda sesi karşıya gitmez. Discord ve oyunlar dahil bütün programlarda geçerlidir.")}>
        <OnOff label={tx("Gürültü engelleme")} value={gate} onPick={(v) => { if (!gateBusy) void suppress(v); }} />
        <p className="mt-2 max-w-[62ch] text-dim">{gateBusy ? tx("Açılıyor…") : gate ? (talking ? tx("Seni duyuyor, mikrofon açık.") : tx("Sessizlik var, mikrofon kısık.")) : tx("Konuştuğun anda mikrofon kendiliğinden açılır.")}</p>
      </Row>
      <Row label={tx("Mikrofonu dene")} help={tx("Kayıt yalnızca bilgisayarının belleğinde durur, çalındıktan sonra silinir.")}>
        <div className="w-full"><div className="h-3 w-full max-w-[420px] overflow-hidden rounded-full bg-tray" role="meter" aria-label={tx("Ses seviyesi")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level)}><div className={`h-full ${level > 92 ? "bg-red" : "bg-teal"}`} style={{ width: `${level}%` }} /></div>
          <div className="mt-3 flex flex-wrap items-center gap-3 pb-1"><button type="button" className="cap" disabled={!!test} onClick={() => void meter(false)}>{tx("Seviyeyi izle")}</button><button type="button" className="cap" disabled={!!test} onClick={() => void meter(true)}>{tx("5 saniye kaydet ve dinle")}</button><button type="button" className="cap" disabled={!test} onClick={() => stop.current()}>{tx("Durdur")}</button><span className="text-dim">{test === "rec" ? tx("Konuş, kaydediliyor…") : test === "play" ? tx("Çalınıyor…") : test === "live" ? tx("Dinleniyor…") : ""}</span></div>
          {error && <p className="mt-2 text-red">{tx(error)}</p>}</div>
      </Row>
      <AtLogin />
    </>
  );
}
/** Ses modu ve gürültü engelleme uygulama açıkken çalışır; bu yüzden açılışta başlatma burada sunulur. */
export function AtLogin() {
  const [on, setOn] = useState<boolean | null>(null), fromStore = useHub((s) => s.fromStore);
  useEffect(() => { void window.uph?.login().then(setOn).catch(() => setOn(false)); }, []);
  if (fromStore) return <Row label={tx("Bilgisayarla birlikte aç")} help={tx("Açılan Windows sayfasında EkipmanHub'ın düğmesini aç.")}><button type="button" className="cap" onClick={() => void window.uph?.login(true)}>{tx("Windows ayarını aç")}</button></Row>;
  return <Row label={tx("Bilgisayarla birlikte aç")} help={tx("Ses modu ve gürültü engelleme EkipmanHub açıkken çalışır. Pencereyi kapatsan da sağ alttaki simgede sürer.")}><OnOff label={tx("Bilgisayarla birlikte aç")} value={!!on} onPick={(v) => void window.uph?.login(v).then((r) => { setOn(r); if (r !== v) notify(tx("Windows bu ayarı kaydetmedi."), "bad"); })} /></Row>;
}
