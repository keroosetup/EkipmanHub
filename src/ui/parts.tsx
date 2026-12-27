import { dec, pct, tx } from "../core/dil";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Outcome } from "../core/store";
import type { LightingState } from "../core/types";

export function Result({ o }: { o?: Outcome }) {
  if (!o) return null;
  const [text, color] = o.state === "busy" ? [tx("Yazılıyor…"), "text-dim"] : o.state === "verified" ? [tx("Yazıldı, cihazdan okunup doğrulandı"), "text-teal"]
    : o.state === "mismatch" ? [tx("Cihaz bu değeri kabul etmedi ({0})", o.got), "text-amber"] : [tx(o.message), "text-red"];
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
export function Slider({ value, min, max, step, unit, digits = 0, onCommit, label }: { value: number; min: number; max: number; step: number; unit: string; digits?: number; onCommit(v: number): void; label: string }) {
  const [v, setV] = useState(value), sent = useRef<number | null>(null);
  useEffect(() => { setV(value); sent.current = null; }, [value]);
  // Bırakınca ve kutudan çıkınca çağrılır; aynı değer cihaza ikinci kez yazılmaz.
  const commit = () => { const n = Number(v.toFixed(digits)); if (n === value) sent.current = null; else if (n !== sent.current) { sent.current = n; onCommit(n); } };
  return (
    <div className="flex w-full max-w-md items-center gap-4">
      <input type="range" aria-label={label} className="min-w-0 flex-1" min={min} max={max} step={step} value={v} onChange={(e) => setV(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      <output className="w-16 text-right">{unit === "%" ? pct(v.toFixed(digits)) : `${dec(v.toFixed(digits))} ${unit}`}</output>
    </div>
  );
}
export function Tabs<T extends string>({ tabs, tab, onTab }: { tabs: readonly (readonly [T, string])[]; tab: T; onTab(t: T): void }) {
  return (
    <div role="tablist" className="flex gap-6 border-b border-line">
      {tabs.map(([id, text]) => <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => onTab(id)}
        className={`-mb-px cursor-pointer border-b-2 pb-2 pt-1 ${tab === id ? "border-teal text-legend" : "border-transparent text-dim hover:text-legend"}`}>{text}</button>)}
    </div>
  );
}
export function LightEditor({ light, onChange, extra }: { light: LightingState; onChange(l: LightingState): void; extra?: ReactNode }) {
  const [color, setColor] = useState(light.color ?? "#ffffff");
  useEffect(() => setColor(light.color ?? "#ffffff"), [light.color]);
  const off = /^(Kapalı|Off)$/.test(light.mode ?? "");
  return (
    <div className="flex w-full flex-col gap-4">
      <Caps label={tx("Işık modu")} options={light.modes.map((m) => ({ value: m, label: tx(m) }))} value={light.mode} onPick={(mode) => onChange({ ...light, mode })} />
      {!off && <>
        {light.color != null && (!light.colorModes || light.colorModes.includes(light.mode ?? "")) && <label className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Renk")}</span>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} onBlur={() => color !== light.color && onChange({ ...light, color })} />
          <input className="field w-24" value={color} maxLength={7} aria-label={tx("Renk kodu")} onChange={(e) => setColor(e.target.value)} onKeyDown={(e) => e.key === tx("Enter") && onChange({ ...light, color })} />
          <button type="button" className="cap" disabled={color === light.color} onClick={() => onChange({ ...light, color })}>{tx("Rengi yaz")}</button></label>}
        {light.brightness != null && light.brightnessLevels && <div className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Parlaklık")}</span><Caps label={tx("Parlaklık")} options={light.brightnessLevels.map((n) => ({ value: n, label: pct(n) }))} value={light.brightness} onPick={(brightness) => onChange({ ...light, brightness })} /></div>}
        {light.brightness != null && !light.brightnessLevels && <div className="flex w-full items-center gap-3"><span className="w-20 shrink-0 text-dim">{tx("Parlaklık")}</span><Slider label={tx("Parlaklık")} value={light.brightness} min={0} max={100} step={1} unit="%" onCommit={(brightness) => onChange({ ...light, brightness })} /></div>}
        {light.speedMax && (!light.speedModes || light.speedModes.includes(light.mode ?? "")) && <div className="flex w-full items-center gap-3"><span className="w-20 shrink-0 text-dim">{tx("Hız")}</span><Slider label={tx("Efekt hızı")} value={Math.round(((light.speed ?? 0) / light.speedMax) * 100)} min={0} max={100} step={1} unit="%" onCommit={(v) => onChange({ ...light, speed: Math.round((v / 100) * light.speedMax!) })} /></div>}
        {light.speeds && (!light.speedModes || light.speedModes.includes(light.mode ?? "")) && <div className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Hız")}</span><Caps label={tx("Efekt hızı")} options={light.speeds.map((n) => ({ value: n, label: String(n) }))} value={light.speed} onPick={(speed) => onChange({ ...light, speed })} /></div>}
        {extra}
      </>}
    </div>
  );
}
