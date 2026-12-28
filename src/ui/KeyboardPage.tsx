import { dec, tx } from "../core/dil";
import { useEffect, useMemo, useRef, useState } from "react";
import { keyId, keyLabel, keyWidth } from "../core/keys";
import { KEYBOARD_SETTINGS as S, type KeyboardSettingKey } from "../core/settings";
import { applyKeys, applySetting, previewLight, type LiveSession } from "../core/store";
import type { KeyboardClient, KeyboardState, Peripheral, SocdMode } from "../core/types";
import { sleepText } from "./MousePage";
import { Caps, LightEditor, OnOff, Result, Row, Slider, Tabs } from "./parts";
import { ProfilePanel } from "./ProfilePanel";

const TABS = [["keys", tx("Tuş hassasiyeti")], ["advanced", "SOCD"], ["light", tx("Aydınlatma")], ["performance", tx("Performans")], ["profiles", tx("Profiller")]] as const;
const SOCD: { value: SocdMode; label: string }[] = [{ value: "last", label: tx("Son basılan") }, { value: "neutral", label: tx("Nötr") }, { value: "first", label: tx("İlk basılan") }];
const mm = (n: number) => dec(n.toFixed(Math.abs(n * 10 - Math.round(n * 10)) > 1e-6 ? 2 : 1));

export function KeyboardPage({ device, session }: { device: Peripheral; session: LiveSession }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>((session.client as KeyboardClient).readKey || (session.client as KeyboardClient).readKeys ? "keys" : (session.status as KeyboardState).light ? "light" : "performance");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const s = session.status as KeyboardState, c = session.client as KeyboardClient;
  const set = (k: KeyboardSettingKey, v: unknown) => applySetting(device.id, k, v);
  const can = (k: KeyboardSettingKey) => S[k].can(c, s);
  const row = (k: KeyboardSettingKey) => ({ outcome: session.outcomes[k], off: !can(k) });
  const label = useMemo(() => new Map((s.matrix ?? []).flatMap((r, ri) => r.map((code, ci) => [keyId(ri, ci), code ? keyLabel(code) : ""] as const))), [s.matrix]);
  const ids = [...label].filter(([, t]) => t).map(([id]) => id);
  const byName = (...names: string[]) => new Set(ids.filter((id) => names.includes(label.get(id)!)));
  const map = s.matrix && (tab === "keys" || tab === "advanced" || (tab === "light" && !!c.setKeyColor));
  return (
    <>
      <Tabs tabs={TABS.filter(([id]) => (id !== "keys" || !!(c.readKey || c.readKeys)) && (id !== "advanced" || can("socd")) && (id !== "light" || can("light") || !!c.setKeyColor))} tab={tab} onTab={(t) => setTab(t)} />
      {map && <div className="pt-5">
        <Board matrix={s.matrix!} session={session} picked={picked} setPicked={setPicked} colors={tab === "light"} />
        <div className="mt-4 flex flex-wrap items-center gap-2 pb-1">
          <button type="button" className="cap" onClick={() => setPicked(new Set(ids))}>{tx("Tüm tuşlar")}</button>
          <button type="button" className="cap" onClick={() => setPicked(byName("W", "A", "S", "D"))}>{tx("WASD")}</button>
          {s.matrix!.map((r, i) => <button key={i} type="button" className="cap" onClick={() => setPicked(new Set(r.flatMap((code, ci) => (code ? [keyId(i, ci)] : []))))}>{tx("{0}. satır", i + 1)}</button>)}
          <button type="button" className="cap" disabled={!picked.size} onClick={() => setPicked(new Set())}>{tx("Seçimi kaldır")}</button>
          <span className="ml-2 text-dim">{picked.size ? tx("{0} tuş seçili", picked.size) : tx("Tuşa tıkla veya sürükleyerek seç")}</span>
        </div>
      </div>}
      <div key={tab} className="tab-in">
      {tab === "keys" && <>
        <KeyEditor key={[...picked].join()} id={device.id} picked={[...picked]} session={session} s={s} />
        <Row label={S.deadZone.label} help={tx("Tuşun en üstünde ve en altında yok sayılan mesafe. Titreşimle istemsiz basmayı önler.")} {...row("deadZone")}>
          {s.deadZone && (["top", "bottom"] as const).map((k) => <div key={k} className="flex w-full items-center gap-3"><span className="w-10 text-dim">{k === "top" ? tx("Üst") : tx("Alt")}</span><Slider label={k === "top" ? tx("Üst ölü bölge") : tx("Alt ölü bölge")} value={s.deadZone![k]} min={0} max={0.5} step={0.05} digits={2} unit="mm" onCommit={(v) => set("deadZone", { ...s.deadZone!, [k]: v })} /></div>)}
        </Row>
      </>}
      {tab === "advanced" && <Socd {...{ s, set, picked, setPicked, label, byName }} row={row("socd")} />}
      {tab === "light" && <>
        <Row label={tx("Tuş rengi")} help={tx("Önce tuşları seç, sonra rengi ver.")} outcome={session.outcomes.keys} off={!c.setKeyColor}><PaintKeys id={device.id} picked={[...picked]} /></Row>
        <Row label={tx("Efekt")} {...row("light")}>{s.light && <LightEditor light={s.light} onChange={(l) => set("light", { ...s.light, ...l })} onPreview={c.previewLight && ((l) => previewLight(device.id, l))} extra={s.light.directions && <div className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Yön")}</span><Caps label={tx("Efekt yönü")} options={s.light.directions.map((d) => ({ value: d, label: tx(d) }))} value={s.light.direction} onPick={(direction) => set("light", { ...s.light, direction })} /></div>} />}</Row>
      </>}
      {tab === "performance" && <>
        <Row label={S.polling.label} help={tx("Yüksek hız gecikmeyi azaltır, işlemciyi biraz daha yorar.")} {...row("polling")}><Caps label={tx("Polling")} options={(s.pollingRates ?? []).map((v) => ({ value: v, label: `${v} Hz` }))} value={s.pollingRateHz} onPick={(v) => set("polling", v)} /></Row>
        <Row label={S.gameMode.label} {...row("gameMode")}><OnOff label={tx("Oyun modu")} value={s.gameMode} onPick={(v) => set("gameMode", v)} /></Row>
        <Row label={S.sleep.label} {...row("sleep")}><Caps label={tx("Uyku süresi")} options={(s.sleepOptions ?? []).map((v) => ({ value: v, label: sleepText(v) }))} value={s.sleepSeconds} onPick={(v) => set("sleep", v)} /></Row>
        <Row label={tx("Yazılım sürümü")}><p>{s.firmware.join(", ") || tx("Okunamadı")}</p></Row>
      </>}
      {tab === "profiles" && <ProfilePanel device={device} session={session} />}
      </div>
    </>
  );
}

function Board({ matrix, session, picked, setPicked, colors }: { matrix: number[][]; session: LiveSession; picked: ReadonlySet<string>; setPicked(s: ReadonlySet<string>): void; colors: boolean }) {
  const drag = useRef<{ add: boolean; set: Set<string> } | null>(null);
  useEffect(() => { const end = () => { drag.current = null; }; window.addEventListener("pointerup", end); return () => window.removeEventListener("pointerup", end); }, []);
  const touch = (id: string) => { const d = drag.current; if (!d) return; if (d.add) d.set.add(id); else d.set.delete(id); setPicked(new Set(d.set)); };
  return (
    <div className="max-w-[920px] rounded-lg bg-tray p-3" role="group" aria-label={tx("Klavye haritası")}>
      {matrix.map((r, ri) => <div key={ri} className="mb-1.5 flex gap-1.5 last:mb-0.5">
        {r.map((code, ci) => { if (!code) return null; const id = keyId(ri, ci), k = session.keys[id]; return (
          <button key={id} type="button" className="key" style={{ flex: `${keyWidth(code)} ${keyWidth(code)} 0` }} aria-pressed={picked.has(id)}
            aria-label={`${keyLabel(code)}${k ? `, ${mm(k.travel)} mm${k.rt.enabled ? tx(", rapid trigger açık") : ""}` : ""}`}
            onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); drag.current = { add: !picked.has(id), set: new Set(picked) }; touch(id); }} onPointerEnter={() => touch(id)}
            onKeyDown={(e) => { if (e.key === " " || e.key === tx("Enter")) { e.preventDefault(); const n = new Set(picked); if (!n.delete(id)) n.add(id); setPicked(n); } }}>
            <span className="truncate">{keyLabel(code)}</span>
            {k && (colors ? <span className="h-1.5 w-full rounded-full" style={{ background: k.color ?? "transparent" }} /> : <small className="flex w-full justify-between"><span>{mm(k.travel)}</span>{k.rt.enabled && <b className="text-teal" title={tx("Rapid trigger açık")}>{tx("RT")}</b>}</small>)}
          </button>); })}
      </div>)}
    </div>
  );
}

function KeyEditor({ id, picked, session, s }: { id: string; picked: string[]; session: LiveSession; s: KeyboardState }) {
  const first = session.keys[picked[0] ?? ""];
  const [travel, setTravel] = useState(first?.travel ?? 1.2);
  const [rt, setRt] = useState(() => { const v = first?.rt ?? { enabled: true, press: 0.3, release: 0.3 }, l = s.rtLimits, f = (n: number) => Math.min(l.max, Math.max(l.min, n)); return { ...v, press: f(v.press), release: f(v.release) }; });
  const t = s.travelLimits, r = s.rtLimits, d = (n: number) => (n < 0.1 ? 2 : 1), mode = s.rtMode ?? "full";
  return (
    <>
      <Row label={tx("Tetiklenme mesafesi")} help={tx("Tuşun ne kadar inince basılmış sayılacağı. Düşük değer daha hızlı, yüksek değer yanlış basmaya karşı daha güvenli.")}><Slider label={tx("Tetiklenme mesafesi")} value={travel} min={t.min} max={t.max} step={t.step} digits={d(t.step)} unit="mm" onCommit={setTravel} /></Row>
      {mode === "full" && <Row label={tx("Rapid trigger")} help={tx("Tuş, tamamen kalkmasını beklemeden yön değiştirdiği anda bırakılır ve yeniden basılır.")}>
        <OnOff label={tx("Rapid trigger")} value={rt.enabled} onPick={(enabled) => setRt({ ...rt, enabled })} />
        {rt.enabled && (["press", "release"] as const).map((k) => <div key={k} className="flex w-full items-center gap-3"><span className="w-16 text-dim">{k === "press" ? tx("Basım") : tx("Bırakma")}</span><Slider label={k === "press" ? tx("Basım hassasiyeti") : tx("Bırakma hassasiyeti")} value={rt[k]} min={r.min} max={r.max} step={r.step} digits={d(r.step)} unit="mm" onCommit={(v) => setRt({ ...rt, [k]: v })} /></div>)}
      </Row>}
      {mode === "single" && <Row label={tx("Rapid trigger")} help={tx("Tuşun yeniden basılmış veya bırakılmış sayılması için gereken hareket.")}><Slider label={tx("Rapid trigger mesafesi")} value={rt.press} min={r.min} max={r.max} step={r.step} digits={d(r.step)} unit="mm" onCommit={(v) => setRt({ enabled: true, press: v, release: v })} /></Row>}
      <div className="flex items-center gap-4 py-4">
        <button type="button" className="cap cap-main" disabled={!picked.length} onClick={() => void applyKeys(id, picked, mode === "none" ? { travel } : { travel, rt })}>{picked.length ? tx("{0} tuşa yaz", picked.length) : tx("Önce tuş seç")}</button>
        <Result o={session.outcomes.keys} />
      </div>
    </>
  );
}
function PaintKeys({ id, picked }: { id: string; picked: string[] }) {
  const [color, setColor] = useState("#5fb3a8");
  return <div className="flex items-center gap-3 pb-1"><input type="color" aria-label={tx("Tuş rengi")} value={color} onChange={(e) => setColor(e.target.value)} /><button type="button" className="cap" disabled={!picked.length} onClick={() => void applyKeys(id, picked, { color })}>{picked.length ? tx("{0} tuşu boya", picked.length) : tx("Önce tuş seç")}</button></div>;
}
function Socd({ s, set, picked, setPicked, label, byName, row }: { s: KeyboardState; set(k: KeyboardSettingKey, v: unknown): void; picked: ReadonlySet<string>; setPicked(p: ReadonlySet<string>): void; label: Map<string, string>; byName(...n: string[]): Set<string>; row: object }) {
  const pairs = s.socd ?? [], two = [...picked];
  const add = (a: string, b: string) => { set("socd", [...pairs, { a, b, mode: "last" }]); setPicked(new Set()); };
  const [a] = byName("A"), [d] = byName("D");
  const used = new Set(pairs.flatMap((p) => [p.a, p.b]));
  return (
    <Row label={tx("SOCD / Snap Tap")} help={<>{tx("Karşılıklı iki tuşa aynı anda basınca hangisinin geçerli olacağı.")}{" "}<span className="text-amber">{tx("Bazı oyunlar (örneğin CS2) bu özelliği yasaklıyor, açmadan önce oynadığın oyunun kuralına bak.")}</span></>} {...row}>
      {pairs.map((p, i) => <div key={p.a + p.b} className="flex flex-wrap items-center gap-4"><b className="w-16">{label.get(p.a)} / {label.get(p.b)}</b>
        <Caps label={tx("Öncelik")} options={SOCD} value={p.mode} onPick={(mode) => set("socd", pairs.map((x, n) => (n === i ? { ...x, mode } : x)))} />
        <button type="button" className="cursor-pointer text-dim hover:text-red" onClick={() => set("socd", pairs.filter((_, n) => n !== i))}>{tx("Sil")}</button></div>)}
      <div className="flex gap-3 pb-1">
        <button type="button" className="cap" disabled={two.length !== 2 || two.some((x) => used.has(x))} onClick={() => add(two[0]!, two[1]!)}>{two.length === 2 ? tx("{0} / {1} çiftini ekle", label.get(two[0]!), label.get(two[1]!)) : tx("Çift için iki tuş seç")}</button>
        {a && d && !used.has(a) && !used.has(d) && <button type="button" className="cap" onClick={() => add(a, d)}>{tx("A / D ekle")}</button>}
      </div>
    </Row>
  );
}
