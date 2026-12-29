import { useEffect, useRef, useState } from "react";
import { tx } from "../../shared/i18n";
import type { Macro, MacroEvent } from "../../shared/types";
import { saveMacros } from "../../state/choices";
import { getHub, notify, useHub } from "../../state/hub";
import { clampDelay, closeOpenKeys, MAX_DELAY, MAX_STEPS, nextName, timeline } from "../../tools/macro";

/** Açıkken basılan ve bırakılan her tuş, aradaki süreyle birlikte add'e verilir. */
function useRecorder(on: boolean, add: (event: MacroEvent) => void): void {
  const latest = useRef(add);
  useEffect(() => {
    latest.current = add;
  });
  useEffect(() => {
    if (!on) return undefined;
    let last = 0;
    const listen =
      (type: MacroEvent["type"]) =>
      (e: KeyboardEvent): void => {
        // Kayıt sürerken bir pencere açıldıysa tuşlar oraya gider.
        if (getHub().overlays) return;
        e.preventDefault();
        if (e.repeat || !e.code) return;
        const now = performance.now();
        latest.current({ type, key: e.code.replace(/^(Key|Digit)/, ""), delayMs: last ? Math.round(now - last) : 0 });
        last = now;
      };
    const down = listen("down");
    const up = listen("up");
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [on]);
}
export function MacroPage() {
  const macros = useHub((s) => s.macros);
  const [name, setName] = useState(() => nextName(macros));
  const [events, setEvents] = useState<readonly MacroEvent[]>([]);
  const [recording, setRecording] = useState(false);
  /** Düzenlenen, saklanmış makro. */
  const [id, setId] = useState<string | null>(null);
  useRecorder(recording, (event) => setEvents((list) => (list.length < MAX_STEPS ? [...list, event] : list)));

  const record = (): void => {
    setEvents([]);
    // Saklanmış makro açıkken yeni kayıt, onun üstüne yazmaz.
    if (id && macros.some((m) => m.id === id && m.name === name.trim())) setName(nextName(macros));
    setId(null);
    setRecording(true);
  };
  const stop = (): void => {
    setRecording(false);
    setEvents(closeOpenKeys);
  };
  const store = (): void => {
    const macro: Macro = { id: id ?? crypto.randomUUID(), name: name.trim(), events: [...events] };
    if (!saveMacros([...macros.filter((m) => m.id !== macro.id), macro])) {
      notify(tx("Bu bilgisayarda yer kalmadığı için makro kalıcı kaydedilemedi."), "bad");
      return;
    }
    setId(macro.id);
    notify(tx("Makro kaydedildi."));
  };
  const edit = (m: Macro): void => {
    setId(m.id);
    setName(m.name);
    setEvents(m.events);
  };
  const remove = (m: Macro): void => {
    saveMacros(macros.filter((x) => x.id !== m.id));
    if (id === m.id) setId(null);
  };
  return (
    <>
      <h1 className="text-2xl font-semibold">{tx("Makrolar")}</h1>
      <p className="mt-1 max-w-[75ch] text-dim">{tx("Makrolar bu bilgisayarda saklanır. Şimdilik mouse'un içine yazılmıyor.")}</p>
      <div className="my-5 flex flex-wrap gap-3">
        <input className="field w-56" aria-label={tx("Makro adı")} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        {recording ? (
          <button type="button" className="cap cap-main" onMouseDown={stop}>
            {tx("Kaydı bitir")}
          </button>
        ) : (
          <button
            type="button"
            className="cap"
            onClick={(e) => {
              e.currentTarget.blur();
              record();
            }}
          >
            {tx("Tuşları kaydet")}
          </button>
        )}
        <button type="button" className="cap cap-main" disabled={recording || !events.length || !name.trim()} onClick={store}>
          {tx("Makroyu sakla")}
        </button>
      </div>
      {recording && <p className="text-amber">{tx("Kayıt açık: tuşlara bas. En fazla {0} adım.", MAX_STEPS)}</p>}
      {events.length > 0 && (
        <>
          <Timeline events={events} />
          <Steps events={events} onChange={setEvents} />
        </>
      )}
      <h2 className="mt-8 mb-2 text-lg font-semibold">{tx("Saklanan makrolar")}</h2>
      {macros.map((m) => (
        <div key={m.id} className="flex items-center gap-4 border-b border-line/60 py-2">
          <b className="w-48 truncate font-semibold">{m.name}</b>
          <span className="flex-1 text-dim">{tx("{0} adım", m.events.length)}</span>
          <button type="button" className="cap" disabled={recording} onClick={() => edit(m)}>
            {tx("Düzenle")}
          </button>
          <button type="button" className="cursor-pointer px-2 text-dim hover:text-red" onClick={() => remove(m)}>
            {tx("Sil")}
          </button>
        </div>
      ))}
      {!macros.length && <p className="text-dim">{tx("Henüz makro yok.")}</p>}
    </>
  );
}
function Timeline({ events }: { events: readonly MacroEvent[] }) {
  const { total, presses } = timeline(events);
  const share = (ms: number): string => `${(ms / Math.max(total, 1)) * 100}%`;
  const keys = [...new Set(events.map((e) => e.key))];
  return (
    <div className="my-4 rounded-lg bg-tray p-4" role="img" aria-label={tx("Zaman çizelgesi")}>
      {keys.map((key) => (
        <div key={key} className="mb-2 flex items-center gap-3">
          <span className="w-20 shrink-0 truncate text-right">{key}</span>
          <div className="relative h-6 flex-1 rounded bg-capedge">
            {presses.map((p, i) => (p.key === key ? <span key={i} className="absolute inset-y-0.5 min-w-1 rounded-sm bg-teal" style={{ left: share(p.from), width: share(p.to - p.from) }} /> : null))}
          </div>
        </div>
      ))}
      <p className="text-right text-[13px] text-dim">{tx("Toplam {0} ms", total)}</p>
    </div>
  );
}
function Steps({ events, onChange }: { events: readonly MacroEvent[]; onChange(events: MacroEvent[]): void }) {
  return (
    <ol className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-8">
      {events.map((e, i) => (
        <li key={i} className="flex items-center gap-3 border-b border-line/60 py-1.5">
          <input
            type="number"
            className="field w-20"
            min={0}
            max={MAX_DELAY}
            aria-label={tx("{0}. adım gecikmesi", i + 1)}
            value={e.delayMs}
            onChange={(x) => {
              const delayMs = clampDelay(x.target.valueAsNumber);
              onChange(events.map((v, n) => (n === i ? { ...v, delayMs } : v)));
            }}
          />
          <span className="text-dim">{tx("ms sonra")}</span>
          <span>
            {e.key} {e.type === "down" ? tx("bas") : tx("bırak")}
          </span>
        </li>
      ))}
    </ol>
  );
}
