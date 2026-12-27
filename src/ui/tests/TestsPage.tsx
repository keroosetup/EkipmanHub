import { dec, pct as percent, tx } from "../../core/dil";
import { useEffect, useRef, useState } from "react";
import { BANDS, preamp } from "../../core/eq";
import { BounceDetector, CHATTER_MS, DOUBLE_CLICK_MS, nearestRate, RATES, RateCounter, stickOffset, suggestedDeadzone } from "../../core/measure";
import { endpointOf } from "../../core/engine";
import { groupDevices } from "../../core/enumeration";
import type { Peripheral } from "../../core/types";
import { useHub } from "../../core/store";
import { guessLayout, keyCodes, TEST_LAYOUTS } from "../../core/test-layouts";
import { Caps, Row, Slider, Tabs } from "../parts";

const TABS = [["hz", tx("Polling hızı")], ["click", tx("Çift tıklama")], ["keys", tx("Klavye")], ["pad", tx("Kontrolcü")], ["audio", tx("Ses")]] as const;
export function TestsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("hz");
  return <><h1 className="mb-1 text-2xl font-semibold">{tx("Testler")}</h1><p className="mb-5 text-dim">{tx("Her markayla çalışır, sürücü gerekmez.")}</p><Tabs tabs={TABS} tab={tab} onTab={(t) => setTab(t)} /><div className="pt-5">{tab === "hz" ? <Hz /> : tab === "click" ? <Clicks /> : tab === "keys" ? <Keys /> : tab === "pad" ? <Pad /> : <AudioTest />}</div></>;
}
const Big = ({ label, value }: { label: string; value: string }) => <div><p className="text-dim">{label}</p><p className="text-3xl font-semibold">{value}</p></div>;

function Hz() {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [on, setOn] = useState(false), [now, setNow] = useState(0), [best, setBest] = useState(0), count = useRef(new RateCounter()), free = useRef(false), hist = useRef<number[]>([]);
  useEffect(() => {
    const el = box.current!, change = () => { free.current = false; setOn(document.pointerLockElement === el); };
    // Kilitliyken Windows'un ham girişi okunur: her mouse raporu ayrı gelir, imleç hızı ve ekran yenilemesi karışmaz.
    const move = (e: Event) => { if (free.current || document.pointerLockElement === el) count.current.add(performance.now(), (e as PointerEvent).getCoalescedEvents?.().length || 1); };
    document.addEventListener("pointerlockchange", change); el.addEventListener("pointerrawupdate", move);
    const timer = setInterval(() => {
      const hz = count.current.now(performance.now()); setNow(hz); setBest(count.current.best);
      hist.current = [...hist.current, hz].slice(-120);
      const c = canvas.current; if (!c) return; const d = devicePixelRatio, w = (c.width = c.clientWidth * d), h = (c.height = c.clientHeight * d), g = c.getContext("2d")!, top = RATES.find((v) => v * 1.1 >= Math.max(250, ...hist.current)) ?? 8000;
      const css = getComputedStyle(c), ink = (n: string) => css.getPropertyValue(`--color-${n}`).trim(); g.font = `${12 * d}px "Archivo Variable"`; g.fillStyle = ink("dim"); g.strokeStyle = ink("line");
      for (const f of [0.5, 1]) { const y = h - (h * f) / 1.15; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.fillText(`${top * f} Hz`, 6 * d, y - 5 * d); }
      g.strokeStyle = ink("teal"); g.lineWidth = 2 * d; g.beginPath(); hist.current.forEach((v, i) => { const x = (i / 119) * w, y = h - (v / top) * (h / 1.15); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
    }, 100);
    return () => { clearInterval(timer); document.removeEventListener("pointerlockchange", change); el.removeEventListener("pointerrawupdate", move); if (document.pointerLockElement === el) document.exitPointerLock(); };
  }, []);
  const start = async () => { count.current = new RateCounter(); hist.current = []; setBest(0); try { await (box.current!.requestPointerLock as (o?: object) => Promise<void>)({ unadjustedMovement: true }); } catch { try { await box.current!.requestPointerLock(); } catch { free.current = true; setOn(true); } } };
  return <><div className="mb-4 flex items-end gap-12"><Big label={tx("Şu an")} value={`${now} Hz`} /><Big label={tx("En yüksek")} value={`${best} Hz`} />{best > 0 && <Big label={tx("Mouse'un ayarı")} value={`${nearestRate(best)} Hz`} />}</div>
    <div ref={box} role="button" tabIndex={0} onClick={() => { if (free.current) { free.current = false; setOn(false); } else if (on) document.exitPointerLock(); else void start(); }} onKeyDown={(e) => { if (e.key === tx("Enter") && !on) void start(); }} className="relative h-72 cursor-pointer rounded-lg bg-tray"><canvas ref={canvas} className="absolute inset-0 h-full w-full" /><p className="pointer-events-none absolute inset-x-0 top-4 text-center text-lg">{on ? tx("Mouse'u hızlı ve kesintisiz daireler çizerek oynat. Bitirmek için tıkla.") : best ? tx("Yeniden ölçmek için tıkla") : tx("Ölçümü başlatmak için tıkla")}</p></div>
    <p className="mt-3 max-w-[75ch] text-dim">{tx("En doğru sonuç için arka plandaki oyunları kapat ve mouse'u durdurmadan oynat.")}</p></>;
}
function Clicks() {
  const names = [tx("Sol"), tx("Orta"), tx("Sağ"), tx("Geri"), tx("İleri")];
  const [count, setCount] = useState([0, 0, 0, 0, 0]), [bad, setBad] = useState<{ b: number; ms: number }[]>([]), det = useRef(new BounceDetector(DOUBLE_CLICK_MS));
  return <><button type="button" className="grid h-56 w-full cursor-pointer place-items-center rounded-lg bg-tray text-lg active:bg-cap" onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => { e.preventDefault(); const b = e.button, ms = det.current.down(b, e.timeStamp); setCount((c) => c.map((n, i) => (i === b ? n + 1 : n))); if (ms != null) setBad((v) => [{ b, ms }, ...v].slice(0, 50)); }} onMouseUp={(e) => { e.preventDefault(); det.current.release(e.button, e.timeStamp); }}>{tx("Bu alana her tuşla tek tek tıkla")}</button>
    <div className="my-5 flex gap-10">{names.map((n, i) => <Big key={n} label={n} value={String(count[i])} />)}<button type="button" className="cap self-end" onClick={() => { setCount([0, 0, 0, 0, 0]); setBad([]); }}>{tx("Sıfırla")}</button></div>
    {bad.length ? <><p className="text-red">{bad.length}{" "}{tx("şüpheli çift tıklama. Tek bastığın halde sayı ikişer artıyorsa switch yıpranmış olabilir, debounce süresini artırmayı dene.")}</p><p className="mt-1 text-dim">{bad.slice(0, 8).map((x) => `${names[x.b]} ${x.ms.toFixed(0)} ms`).join(", ")}</p></> : <p className="text-dim">{tx("Şüpheli çift tıklama yok.")}{" "}{DOUBLE_CLICK_MS}{" "}{tx("ms'den kısa aralıklar burada görünür.")}</p>}</>;
}
function Keys() {
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set()), [seen, setSeen] = useState<ReadonlySet<string>>(new Set()), [bad, setBad] = useState<string[]>([]), [max, setMax] = useState(0), det = useRef(new BounceDetector(CHATTER_MS)), [skip, setSkip] = useState<ReadonlySet<string>>(new Set());
  const [size, setSize] = useState(() => { const s = useHub.getState(), k = groupDevices(s.raw).find((d) => d.category === "keyboard" && d.brandId); return guessLayout((k && (s.sessions[k.id]?.status?.name ?? k.name)) || ""); });
  const layout = TEST_LAYOUTS.find((x) => x.id === size)!;
  useEffect(() => {
    const h = new Set<string>();
    const d = (e: KeyboardEvent) => { e.preventDefault(); if (e.repeat || h.has(e.code)) return; const ms = det.current.down(e.code, e.timeStamp); if (ms != null) setBad((v) => [`${e.code.replace(/^(Key|Digit)/, "")} ${ms.toFixed(0)} ms`, ...v].slice(0, 50)); h.add(e.code); setHeld(new Set(h)); setSeen((s) => new Set(s).add(e.code)); setMax((m) => Math.max(m, h.size)); };
    const u = (e: KeyboardEvent) => { e.preventDefault(); h.delete(e.code); det.current.release(e.code, e.timeStamp); setHeld(new Set(h)); if (e.code === "PrintScreen") setSeen((s) => new Set(s).add(e.code)); };
    const blur = () => { h.clear(); setHeld(new Set()); };
    window.addEventListener("keydown", d); window.addEventListener("keyup", u); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", d); window.removeEventListener("keyup", u); window.removeEventListener("blur", blur); };
  }, []);
  const all = keyCodes(layout.rows).filter((c) => !skip.has(c)), known = new Set(keyCodes(layout.rows)), others = [...seen].filter((c) => !known.has(c)), done = all.filter((c) => seen.has(c)), missing = layout.rows.flat().filter((k) => Array.isArray(k) && k[0] && !skip.has(k[0]) && !seen.has(k[0])) as [string, string][];
  return <><Caps label={tx("Klavye boyutu")} options={TEST_LAYOUTS.map((x) => ({ value: x.id, label: x.label }))} value={size} onPick={(v) => { setSize(v); setSkip(new Set()); (document.activeElement as HTMLElement | null)?.blur(); }} />
    <div className={`mt-4 rounded-lg bg-tray p-3 ${["98", "104", "87"].includes(size) ? "" : "max-w-[920px]"}`}>{layout.rows.map((r, i) => <div key={i} className="mb-1.5 flex gap-1">{r.map((k, n) => typeof k === "number" ? <span key={n} style={{ flex: `${k} ${k} 0` }} /> : <button type="button" tabIndex={-1} key={n} className="key !h-11 !px-1.5 !text-[12px]" disabled={!k[0]} aria-pressed={held.has(k[0])} style={{ flex: `${k[2] ?? 1} ${k[2] ?? 1} 0`, opacity: !k[0] || skip.has(k[0]) ? 0.35 : 1 }} onMouseDown={(e) => { e.preventDefault(); const s = new Set(skip); if (!s.delete(k[0])) s.add(k[0]); setSkip(s); }}><span className="truncate">{k[1]}</span>{seen.has(k[0]) && <span className="h-1 w-full rounded-full bg-teal" />}</button>)}</div>)}</div>
    <div className="my-5 flex gap-12"><Big label={tx("Çalışan tuş")} value={`${done.length} / ${all.length}`} /><Big label={tx("Aynı anda en çok")} value={String(max)} /><Big label={tx("Sıçrama (chatter)")} value={String(bad.length)} /><button type="button" className="cap self-end" onClick={(e) => { e.currentTarget.blur(); setSeen(new Set()); setBad([]); setMax(0); }}>{tx("Sıfırla")}</button></div>
    {done.length === all.length ? <p className={bad.length ? "text-red" : "text-teal"}>{bad.length ? tx("Tüm tuşlar çalışıyor ama sıçrama yapan tuş var.") : tx("Tüm tuşlar sorunsuz çalışıyor.")}</p> : missing.length <= 12 && <p>{tx("Kalan tuşlar:")}{" "}{missing.map((k) => k[1]).join(", ")}</p>}
    {bad.length > 0 && <p className="text-red">{bad.slice(0, 10).join(", ")}</p>}{others.length > 0 && <p className="text-dim">{tx("Bu boyutta olmayan ama basılan tuşlar:")}{" "}{others.join(", ")}</p>}
    <p className="mt-2 max-w-[75ch] text-dim">{tx("Her tuşa bir kez bas. Klavyende olmayan bir tuş görünüyorsa üstüne tıkla, sayılmaz. Fn tuşu bilgisayara bildirilmez.")}</p></>;
}
function Pad() {
  const [pad, setPad] = useState<{ index: number; id: string; axes: number[]; buttons: number[]; rumble: boolean } | null>(null), [rest, setRest] = useState<[number, number] | null>(null), sampling = useRef<{ until: number; max: [number, number] } | null>(null);
  useEffect(() => {
    let f = 0;
    const tick = () => {
      const p = navigator.getGamepads().find(Boolean) ?? null;
      setPad(p && { index: p.index, id: p.id, axes: [...p.axes], buttons: p.buttons.map((b) => b.value), rumble: !!p.vibrationActuator });
      const s = sampling.current;
      if (s && p) { s.max = [Math.max(s.max[0], stickOffset(p.axes[0] ?? 0, p.axes[1] ?? 0)), Math.max(s.max[1], stickOffset(p.axes[2] ?? 0, p.axes[3] ?? 0))]; if (performance.now() > s.until) { setRest(s.max); sampling.current = null; } }
      f = requestAnimationFrame(tick);
    };
    tick(); return () => cancelAnimationFrame(f);
  }, []);
  if (!pad) return <p className="rounded-lg bg-tray p-8 text-lg">{tx("Kontrolcüyü bağla ve bir tuşuna bas.")}</p>;
  const pct = (n: number) => percent(dec((n * 100).toFixed(1)));
  return <><p className="mb-4 text-dim">{pad.id}</p><div className="flex flex-wrap gap-10">{[0, 1].map((i) => { const x = pad.axes[i * 2] ?? 0, y = pad.axes[i * 2 + 1] ?? 0; return <div key={i}><svg viewBox="-110 -110 220 220" className="h-52 w-52" role="img" aria-label={tx("{0} çubuk", i ? tx("Sağ") : tx("Sol"))}><circle r="100" fill="var(--color-tray)" stroke="var(--color-line)" />{rest && <circle r={suggestedDeadzone(rest[i]!) * 100} fill="none" stroke="var(--color-amber)" strokeDasharray="4 3" />}<path d="M-100 0H100M0-100V100" stroke="var(--color-line)" /><circle cx={x * 100} cy={y * 100} r="7" fill="var(--color-teal)" /></svg><p>{i ? tx("Sağ") : tx("Sol")}{" "}{tx("çubuk, merkezden")}{" "}{pct(stickOffset(x, y))}</p></div>; })}
    <div><p className="mb-2 text-dim">{tx("Tuşlar ve tetikler")}</p><div className="grid grid-cols-6 gap-2">{pad.buttons.map((v, i) => <span key={i} className="cap !cursor-default text-center" aria-pressed={v > 0.05}>{i}{v > 0.05 && v < 1 ? ` ${Math.round(v * 100)}` : ""}</span>)}</div></div></div>
    <Row label={tx("Stick drift")} help={tx("Çubuklara dokunmadan başlat, 3 saniye ölçer.")}><button type="button" className="cap" onClick={() => { setRest(null); sampling.current = { until: performance.now() + 3000, max: [0, 0] }; }}>{tx("Ölçümü başlat")}</button>{rest && rest.map((r, i) => <p key={i} className={r > 0.08 ? "text-red" : "text-teal"}>{i ? tx("Sağ") : tx("Sol")}{tx(": boşta")}{" "}{pct(r)}{" "}{tx("sapma, önerilen ölü bölge")}{" "}{pct(suggestedDeadzone(r))}{r > 0.08 ? ". Drift var." : ""}</p>)}</Row>
    <Row label={tx("Titreşim")} off={!pad.rumble}><button type="button" className="cap" onClick={() => void navigator.getGamepads()[pad.index]?.vibrationActuator?.playEffect("dual-rumble", { duration: 500, strongMagnitude: 0.8, weakMagnitude: 0.8 })}>{tx("Yarım saniye titret")}</button></Row></>;
}
export function AudioTest({ eq, device }: { eq?: readonly number[]; device?: Peripheral }) {
  const [outs, setOuts] = useState<MediaDeviceInfo[]>([]), [sink, setSink] = useState(""), [vol, setVol] = useState(10), [state, setState] = useState(""), [error, setError] = useState("");
  const live = useRef<{ ctx: AudioContext; timer?: ReturnType<typeof setInterval> } | null>(null);
  useEffect(() => { void navigator.mediaDevices?.enumerateDevices().then((d) => { if (device) setSink(endpointOf(device, "audiooutput", d)?.deviceId ?? ""); setOuts(d.filter((x) => x.kind === "audiooutput" && x.deviceId !== "default" && x.deviceId !== "communications")); }); return () => stop(); }, []);
  const stop = () => { clearInterval(live.current?.timer); void live.current?.ctx.close(); live.current = null; setState(""); };
  const play = async (pan: number, sweep: boolean) => {
    stop(); setError("");
    const ctx = new AudioContext(); live.current = { ctx };
    try { if (sink) await (ctx as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(sink); } catch { stop(); return setError(tx("Bu ses çıkışı açılamadı. Listeden başka bir çıkış seç.")); }
    if (live.current?.ctx !== ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime, len = sweep ? 20 : 1.5, level = (vol / 100) * 0.5;
    p.pan.value = pan; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + 0.05); gain.gain.setValueAtTime(level, t + len - 0.1); gain.gain.linearRampToValueAtTime(0, t + len);
    if (sweep) { osc.frequency.setValueAtTime(20, t); osc.frequency.exponentialRampToValueAtTime(20000, t + len); live.current.timer = setInterval(() => setState(`${Math.round(20 * 1000 ** Math.min(1, (ctx.currentTime - t) / len))} Hz`), 100); } else { osc.frequency.value = 440; setState(pan < 0 ? tx("Sol kanal") : pan > 0 ? tx("Sağ kanal") : tx("İki kanal")); }
    let tail: AudioNode = osc.connect(gain);
    if (eq) { const pre = ctx.createGain(); pre.gain.value = 10 ** (preamp(eq) / 20); tail = tail.connect(pre); BANDS.forEach((f, i) => { const b = ctx.createBiquadFilter(); b.type = "peaking"; b.frequency.value = f; b.Q.value = 1.41; b.gain.value = eq[i] ?? 0; tail = tail.connect(b); }); }
    tail.connect(p).connect(ctx.destination); osc.start(t); osc.stop(t + len); osc.onended = () => { if (live.current?.ctx === ctx) stop(); };
  };
  return <><Row label={tx("Ses çıkışı")}><select className="field w-96 max-w-full" aria-label={tx("Ses çıkışı")} value={sink} onChange={(e) => setSink(e.target.value)}><option value="">{tx("Windows varsayılanı")}</option>{outs.filter((o) => o.deviceId).map((o) => <option key={o.deviceId} value={o.deviceId}>{o.label || tx("Adsız çıkış")}</option>)}</select>{error && <p className="text-red">{error}</p>}</Row>
    <Row label={tx("Ses düzeyi")} help={tx("Kulağını korumak için düşük başla. Yeni düzey bir sonraki seste geçerli olur.")}><Slider label={tx("Ses düzeyi")} value={vol} min={1} max={100} step={1} unit="%" onCommit={setVol} /></Row>
    <Row label={tx("Kanal testi")} help={tx("Sol ve sağın doğru kulakta olduğunu denetler.")}><Caps label={tx("Kanal")} options={[{ value: -1, label: tx("Sol") }, { value: 0, label: tx("İkisi") }, { value: 1, label: tx("Sağ") }]} value={null} onPick={(v) => void play(v, false)} /></Row>
    <Row label={tx("Frekans taraması")} help={tx("20 saniyede 20 Hz'den 20.000 Hz'e çıkar. Cızırtı veya kayıp olan yeri duyarsın.")}><div className="flex items-center gap-4"><button type="button" className="cap" onClick={() => void play(0, true)}>{tx("Taramayı başlat")}</button><button type="button" className="cap" disabled={!state} onClick={stop}>{tx("Durdur")}</button><span className="text-lg">{state}</span></div></Row></>;
}
