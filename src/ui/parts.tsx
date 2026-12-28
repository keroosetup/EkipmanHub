import { dec, pct, tx } from "../core/dil";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Outcome } from "../core/store";
import type { LightingState } from "../core/types";

export function Result({ o }: { o?: Outcome }) {
  if (!o) return null;
  const [text, color] = o.state === "busy" ? [tx("Yazılıyor…"), "text-dim"] : o.state === "verified" ? [o.blind ? tx("Yazıldı. Bu cihaz ışığını geri bildirmediği için sonucu gözünle kontrol et.") : tx("Yazıldı, cihazdan okunup doğrulandı"), "text-teal"]
    : o.state === "mismatch" && o.note ? [o.note, "text-dim"] : o.state === "mismatch" ? [tx("Cihaz bu değeri kabul etmedi ({0})", o.got), "text-amber"] : [tx(o.message), "text-red"];
  return <p role="status" className={`text-[13px] ${color}`}>{text}</p>;
}
export function Row({ label, help, outcome, children, off }: { label: string; help?: ReactNode; outcome?: Outcome; children?: ReactNode; off?: boolean }) {
  if (off) return null;
  return (
    <div className="grid grid-cols-[minmax(220px,340px)_1fr] gap-x-10 gap-y-2 border-b border-line/60 py-4">
      <div><h3 className="font-semibold">{label}</h3>{help && <p className="mt-0.5 text-[13px] text-dim">{help}</p>}</div>
      <div className="flex min-w-0 flex-col items-start justify-center gap-2">{children}<Result o={outcome} /></div>
    </div>
  );
}
export function Caps<T extends string | number>({ options, value, onPick, label, disabled }: { options: readonly { value: T; label: string }[]; value: T | null | undefined; onPick(v: T): void; label: string; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 pb-1">
      {options.map((o) => <button key={o.value} type="button" className="cap" disabled={disabled} aria-pressed={o.value === value} onClick={() => onPick(o.value)}>{o.label}</button>)}
    </div>
  );
}
export const OnOff = ({ value, onPick, label }: { value: boolean | null | undefined; onPick(v: boolean): void; label: string }) =>
  <Caps label={label} options={[{ value: "on", label: tx("Açık") }, { value: "off", label: tx("Kapalı") }]} value={value == null ? null : value ? "on" : "off"} onPick={(v) => onPick(v === "on")} />;

/** Sürüklerken cihaza yazmaz; bırakınca bir kez yazar. */
export function Slider({ value, min, max, step, unit, digits = 0, onCommit, onLive, label }: { value: number; min: number; max: number; step: number; unit: string; digits?: number; onCommit(v: number): void; /** Sürüklerken her adımda çağrılır. */ onLive?(v: number): void; label: string }) {
  const [v, setV] = useState(value), sent = useRef<number | null>(null);
  useEffect(() => { setV(value); sent.current = null; }, [value]);
  // Bırakınca ve kutudan çıkınca çağrılır; aynı değer cihaza ikinci kez yazılmaz.
  const commit = () => { const n = Number(v.toFixed(digits)); if (n === value) sent.current = null; else if (n !== sent.current) { sent.current = n; onCommit(n); } };
  return (
    <div className="flex w-full max-w-md items-center gap-4">
      <input type="range" aria-label={label} className="min-w-0 flex-1" min={min} max={max} step={step} value={v} onChange={(e) => { setV(Number(e.target.value)); onLive?.(Number(e.target.value)); }} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      <output className="w-16 text-right">{unit === "%" ? pct(v.toFixed(digits)) : `${dec(v.toFixed(digits))} ${unit}`}</output>
    </div>
  );
}
/** Seçili sekmenin altındaki çizgi, yeni sekmeye kayarak geçer. */
export function Tabs<T extends string>({ tabs, tab, onTab }: { tabs: readonly (readonly [T, string])[]; tab: T; onTab(t: T): void }) {
  const bar = useRef<HTMLDivElement>(null), [line, setLine] = useState<{ x: number; w: number } | null>(null), ready = useRef(false);
  useLayoutEffect(() => {
    let live = true; const measure = () => { const el = live && bar.current?.querySelector<HTMLElement>('[aria-selected="true"]'); if (el) setLine((l) => (l && l.x === el.offsetLeft && l.w === el.offsetWidth ? l : { x: el.offsetLeft, w: el.offsetWidth })); };
    measure(); void document.fonts?.ready.then(measure); const o = new ResizeObserver(measure); o.observe(bar.current!); const first = requestAnimationFrame(() => { ready.current = true; });
    return () => { live = false; o.disconnect(); cancelAnimationFrame(first); };
  }, [tab, tabs.length]);
  return (
    <div ref={bar} role="tablist" className="relative flex gap-6 border-b border-line">
      {tabs.map(([id, text]) => <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => onTab(id)}
        className={`tab cursor-pointer pb-2.5 pt-1 ${tab === id ? "text-legend" : "text-dim hover:text-legend"}`}>{text}</button>)}
      {line && <span aria-hidden="true" className="absolute -bottom-px left-0 h-0.5 bg-teal" style={{ width: line.w, transform: `translateX(${line.x}px)`, transition: ready.current ? "transform .24s cubic-bezier(.3,.9,.3,1), width .24s cubic-bezier(.3,.9,.3,1)" : "none" }} />}
    </div>
  );
}
/** Hazır renkler ve son kullanılanlar; seçince hemen yazılır. */
const PALETTE = ["#ffffff", "#ff2d2d", "#ff7a00", "#ffd000", "#38d430", "#00e5c0", "#00a2ff", "#2b4dff", "#8a3dff", "#ff3dc8"];
const recent = (): string[] => { try { const l = JSON.parse(localStorage.getItem("uph.lastcolors") ?? "[]") as unknown; return Array.isArray(l) ? l.filter((c): c is string => /^#[0-9a-f]{6}$/.test(String(c))).slice(0, 5) : []; } catch { return []; } };
function Swatches({ value, onPick }: { value: string; onPick(c: string): void }) {
  const [last, setLast] = useState(recent), seen = useRef(value);
  useEffect(() => { const c = value.toLowerCase(); if (c === seen.current.toLowerCase() || PALETTE.includes(c)) return; seen.current = c; const t = setTimeout(() => { const next = [c, ...recent().filter((x) => x !== c)].slice(0, 5); localStorage.setItem("uph.lastcolors", JSON.stringify(next)); setLast(next); }, 600); return () => clearTimeout(t); }, [value]);
  return <div role="group" aria-label={tx("Hazır renkler")} className="flex flex-wrap items-center gap-2">{[...PALETTE, ...last.filter((c) => !PALETTE.includes(c))].map((c) => <button key={c} type="button" title={c} aria-label={c} aria-pressed={c === value.toLowerCase()} className="swatch" style={{ background: c }} onClick={() => onPick(c)} />)}</div>;
}
export function LightEditor({ light: real, onChange, onPreview, extra }: { light: LightingState; onChange(l: LightingState): unknown; /** Klavyede anında gösterilebiliyorsa: sürüklerken çağrılır, kalıcı değildir. */ onPreview?(l: LightingState): void; extra?: ReactNode }) {
  // Seçim ekranda hemen değişir; cihazdan okunan değer, bekleyen yazma bitince gösterilir. Hızlı seçimlerde biri diğerini geri almaz.
  const [draft, setDraft] = useState<LightingState | null>(null), now = useRef(real), waiting = useRef(0), picker = useRef<HTMLInputElement>(null);
  const light = draft ?? real, [code, setCode] = useState(light.color ?? "#ffffff"), off = /^(Kapalı|Off)$/.test(light.mode ?? "");
  now.current = light;
  useEffect(() => setCode(light.color ?? "#ffffff"), [light.color]);
  const send = (l: LightingState) => { now.current = l; setDraft(l); waiting.current++; void Promise.resolve(onChange(l)).finally(() => setTimeout(() => { if (!--waiting.current) setDraft(null); }, 0)); };
  const show = (l: LightingState) => { now.current = l; setDraft(l); onPreview?.(l); };
  // Renk penceresi kapanınca bir kez yazılır (React'in onChange'i her adımda çalışır, bu yüzden tarayıcının kendi "change" olayı kullanılır).
  const done = useRef(() => {}); done.current = () => { const l = now.current; if (l.color !== real.color) send(l); };
  const colored = !off && light.color != null && (!light.colorModes || light.colorModes.includes(light.mode ?? ""));
  useEffect(() => { const el = picker.current; if (!el) return; const f = () => done.current(); el.addEventListener("change", f); return () => el.removeEventListener("change", f); }, [colored]);
  const bright = light.brightness != null && (!light.brightnessModes || light.brightnessModes.includes(light.mode ?? ""));
  const valid = /^#[0-9a-f]{6}$/i.test(code), write = () => { if (valid) send({ ...now.current, color: code }); };
  return (
    <div className="flex w-full flex-col gap-4">
      <Caps label={tx("Işık modu")} options={light.modes.map((m) => ({ value: m, label: tx(m) }))} value={light.mode} onPick={(mode) => send({ ...now.current, mode })} />
      {!off && <>
        {colored && <label className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Renk")}</span>
          <input ref={picker} type="color" aria-label={tx("Renk")} value={valid ? code : light.color!} onChange={(e) => { setCode(e.target.value); show({ ...now.current, color: e.target.value }); }} />
          <input className="field w-24" value={code} maxLength={7} aria-label={tx("Renk kodu")} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") write(); }} />
          <button type="button" className="cap" disabled={!valid || code.toLowerCase() === light.color?.toLowerCase()} onClick={write}>{tx("Rengi yaz")}</button></label>}
        {colored && <div className="flex items-start gap-3"><span className="w-20 shrink-0 text-dim">{tx("Hazır")}</span><Swatches value={light.color!} onPick={(color) => { setCode(color); send({ ...now.current, color }); }} /></div>}
        {light.dualColorModes?.includes(light.mode ?? "") && <div className="flex items-start gap-3"><span className="w-20 shrink-0 text-dim">{tx("İkinci renk")}</span><input key={real.color2} type="color" aria-label={tx("İkinci renk")} defaultValue={light.color2 ?? "#000000"} onBlur={(e) => { if (e.target.value !== real.color2) send({ ...now.current, color2: e.target.value }); }} /><Swatches value={light.color2 ?? "#000000"} onPick={(color2) => send({ ...now.current, color2 })} /></div>}
        {bright && light.brightnessLevels && <div className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Parlaklık")}</span><Caps label={tx("Parlaklık")} options={light.brightnessLevels.map((n) => ({ value: n, label: pct(n) }))} value={light.brightness!} onPick={(brightness) => send({ ...now.current, brightness })} /></div>}
        {bright && !light.brightnessLevels && <div className="flex w-full items-center gap-3"><span className="w-20 shrink-0 text-dim">{tx("Parlaklık")}</span><Slider label={tx("Parlaklık")} value={light.brightness!} min={0} max={100} step={1} unit="%" onLive={onPreview && ((brightness) => onPreview({ ...now.current, brightness }))} onCommit={(brightness) => send({ ...now.current, brightness })} /></div>}
        {light.speedMax && (!light.speedModes || light.speedModes.includes(light.mode ?? "")) && <div className="flex w-full items-center gap-3"><span className="w-20 shrink-0 text-dim">{tx("Hız")}</span><Slider label={tx("Efekt hızı")} value={Math.round(((light.speed ?? 0) / light.speedMax) * 100)} min={0} max={100} step={1} unit="%" onLive={onPreview && ((v) => onPreview({ ...now.current, speed: Math.round((v / 100) * light.speedMax!) }))} onCommit={(v) => send({ ...now.current, speed: Math.round((v / 100) * light.speedMax!) })} /></div>}
        {light.speeds && (!light.speedModes || light.speedModes.includes(light.mode ?? "")) && <div className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Hız")}</span><Caps label={tx("Efekt hızı")} options={light.speeds.map((n) => ({ value: n, label: String(n) }))} value={light.speed} onPick={(speed) => send({ ...now.current, speed })} /></div>}
        {extra}
      </>}
    </div>
  );
}
