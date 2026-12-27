import { tx } from "../core/dil";
import { useEffect, useRef, useState } from "react";
import { notify, saveMacros, useHub } from "../core/store";
import type { MacroEvent } from "../core/types";

/** Kayıt sırasında basılı kalan tuşları kapatır: makro bir tuşu asla basılı bırakmaz. */
export function closeOpenKeys(events: readonly MacroEvent[]): MacroEvent[] {
  const open = new Set<string>();
  for (const e of events) if (e.type === "down") open.add(e.key); else open.delete(e.key);
  return [...events, ...[...open].map((key) => ({ type: "up" as const, key, delayMs: 10 }))];
}
/** Boştaki ilk "Makro N" adı. */
export const nextName = (list: readonly { name: string }[]): string => { let n = 1; while (list.some((m) => m.name === tx("Makro {0}", n))) n++; return tx("Makro {0}", n); };
export function MacroPage() {
  const macros = useHub((s) => s.macros);
  const [name, setName] = useState(() => nextName(macros)), [events, setEvents] = useState<MacroEvent[]>([]), [rec, setRec] = useState(false), [id, setId] = useState<string | null>(null);
  const last = useRef(0);
  useEffect(() => {
    if (!rec) return;
    const on = (type: "down" | "up") => (e: KeyboardEvent) => { e.preventDefault(); if (e.repeat) return; const now = performance.now(), delayMs = last.current ? Math.round(now - last.current) : 0; last.current = now; setEvents((v) => (v.length < 64 ? [...v, { type, key: e.code.replace(/^(Key|Digit)/, ""), delayMs }] : v)); };
    const d = on("down"), u = on("up");
    window.addEventListener("keydown", d, true); window.addEventListener("keyup", u, true);
    return () => { window.removeEventListener("keydown", d, true); window.removeEventListener("keyup", u, true); };
  }, [rec]);
  const total = events.reduce((n, e) => n + e.delayMs, 0);
  const keys = [...new Set(events.map((e) => e.key))];
  let t = 0; const at = events.map((e) => (t += e.delayMs)), scale = (ms: number) => `${(ms / Math.max(total, 1)) * 100}%`;
  const stop = () => { setRec(false); setEvents((v) => closeOpenKeys(v)); };
  return (
    <>
      <h1 className="text-2xl font-semibold">{tx("Makrolar")}</h1>
      <p className="mt-1 max-w-[75ch] text-dim">{tx("Makrolar bu bilgisayarda saklanır. Mouse'un içine yazmak, o modelin sürücüsü makroyu destekliyorsa mümkün olur.")}</p>
      <div className="my-5 flex flex-wrap gap-3"><input className="field w-56" aria-label={tx("Makro adı")} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        {rec ? <button type="button" className="cap cap-main" onMouseDown={stop}>{tx("Kaydı bitir")}</button> : <button type="button" className="cap" onClick={(e) => { e.currentTarget.blur(); last.current = 0; setEvents([]); if (id) { setId(null); if (macros.some((m) => m.id === id && m.name === name.trim())) setName(nextName(macros)); } setRec(true); }}>{tx("Tuşları kaydet")}</button>}
        <button type="button" className="cap cap-main" disabled={rec || !events.length || !name.trim()} onClick={() => { const m = { id: id ?? crypto.randomUUID(), name: name.trim(), events }; saveMacros([...macros.filter((x) => x.id !== m.id), m]); setId(m.id); notify(tx("Makro kaydedildi.")); }}>{tx("Makroyu sakla")}</button></div>
      {rec && <p className="text-amber">{tx("Kayıt açık: tuşlara bas. En fazla 64 adım.")}</p>}
      {events.length > 0 && <>
        <div className="my-4 rounded-lg bg-tray p-4" aria-label={tx("Zaman çizelgesi")}>{keys.map((k) => <div key={k} className="mb-2 flex items-center gap-3"><span className="w-20 shrink-0 truncate text-right">{k}</span><div className="relative h-6 flex-1 rounded bg-capedge">{events.map((e, i) => { if (e.key !== k || e.type !== "down") return null; const end = events.findIndex((x, n) => n > i && x.key === k && x.type === "up"); const to = end < 0 ? total : at[end]!; return <span key={i} className="absolute inset-y-0.5 min-w-1 rounded-sm bg-teal" style={{ left: scale(at[i]!), width: scale(to - at[i]!) }} />; })}</div></div>)}<p className="text-right text-[13px] text-dim">{tx("Toplam")}{" "}{total}{" "}{tx("ms")}</p></div>
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-8">{events.map((e, i) => <li key={i} className="flex items-center gap-3 border-b border-line/60 py-1.5"><input type="number" className="field w-20" min={0} max={10000} aria-label={tx("{0}. adım gecikmesi", i + 1)} value={e.delayMs} onChange={(x) => setEvents(events.map((v, n) => (n === i ? { ...v, delayMs: Math.min(10000, Math.max(0, Math.round(x.target.valueAsNumber || 0))) } : v)))} /><span className="text-dim">{tx("ms sonra")}</span><span>{e.key} {e.type === "down" ? tx("bas") : tx("bırak")}</span></li>)}</ol>
      </>}
      <h2 className="mt-8 mb-2 text-lg font-semibold">{tx("Saklanan makrolar")}</h2>
      {macros.map((m) => <div key={m.id} className="flex items-center gap-4 border-b border-line/60 py-2"><b className="w-48 truncate font-semibold">{m.name}</b><span className="flex-1 text-dim">{m.events.length}{" "}{tx("adım")}</span><button type="button" className="cap" onClick={() => { setId(m.id); setName(m.name); setEvents(m.events); }}>{tx("Düzenle")}</button><button type="button" className="cursor-pointer px-2 text-dim hover:text-red" onClick={() => { saveMacros(macros.filter((x) => x.id !== m.id)); if (id === m.id) setId(null); }}>{tx("Sil")}</button></div>)}
      {!macros.length && <p className="text-dim">{tx("Henüz makro yok.")}</p>}
    </>
  );
}
