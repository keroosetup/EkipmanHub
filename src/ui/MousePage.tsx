import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { MOUSE_SETTINGS as S, type MouseSettingKey } from "../core/settings";
import { applySetting, type LiveSession } from "../core/store";
import type { Lod, MouseClient, MouseState, Peripheral } from "../core/types";
import { Caps, LightEditor, OnOff, Row, Slider, Tabs } from "./parts";
import { ProfilePanel } from "./ProfilePanel";

const TABS = [["general", "Genel"], ["dpi", "DPI"], ["performance", "Performans"], ["sensor", "Sensör"], ["buttons", "Tuşlar"], ["profiles", "Profiller"]] as const;
const LOD_TEXT: Record<Lod, string> = { Low: "Düşük", Medium: "Orta", High: "Yüksek" };
export const sleepText = (s: number) => (s === 65535 ? "Hiç" : s < 60 ? `${s} sn` : `${Number((s / 60).toFixed(1)).toLocaleString("tr")} dk`);

const TR: Record<string, string> = { Left: "Sol tuş", Right: "Sağ tuş", Middle: "Tekerlek", Back: "Geri tuşu", Forward: "İleri tuşu", "Left Click": "Sol tık", "Right Click": "Sağ tık", "Middle Click": "Orta tık", "Back Click": "Geri", "Forward Click": "İleri", "Scroll Up": "Yukarı kaydır", "Scroll Down": "Aşağı kaydır", Disabled: "Devre dışı", "DPI Loop": "DPI döngüsü", "DPI Cycle": "DPI döngüsü", "DPI Up": "DPI artır", "DPI Down": "DPI azalt", "Volume Up": "Ses aç", "Volume Down": "Ses kıs", Mute: "Sessiz", "Play/Pause": "Oynat/duraklat", "Next Track": "Sonraki parça", "Previous Track": "Önceki parça", "Double Click": "Çift tık", "Profile Cycle": "Profil değiştir", "Polling Rate Cycle": "Hz değiştir", "LOD Cycle": "LOD değiştir", Stop: "Durdur" };
export const actionText = (a: string) => TR[a] ?? a;
export function MousePage({ device, session }: { device: Peripheral; session: LiveSession }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("general");
  const s = session.status as MouseState, c = session.client as MouseClient;
  const set = (k: MouseSettingKey, v: unknown) => void applySetting(device.id, k, v);
  const can = (k: MouseSettingKey) => S[k].can(c, s);
  const row = (k: MouseSettingKey) => ({ outcome: session.outcomes[k], off: !can(k) });
  return (
    <>
      <Tabs tabs={TABS.filter(([id]) => (id !== "dpi" || can("dpi")) && (id !== "buttons" || can("buttons")))} tab={tab} onTab={(t) => setTab(t)} />
      {tab === "general" && <>
        <Row label="Pil">{s.batteryPercent == null ? <p className="text-dim">Cihaz pil bilgisi vermiyor</p> : <p className="text-2xl font-semibold">%{s.batteryPercent}{s.charging && <span className="ml-3 text-sm font-normal text-teal">Şarj oluyor</span>}</p>}</Row>
        <Row label="Yazılım sürümü"><p>{s.firmware.join(", ") || "Okunamadı"}</p></Row>
        <Row label="Uyku süresi" help="Hareketsiz kaldığında pili korumak için kapanma süresi." {...row("sleep")}><Caps label="Uyku süresi" options={(s.sleepOptions ?? []).map((v) => ({ value: v, label: sleepText(v) }))} value={s.sleepSeconds} onPick={(v) => set("sleep", v)} /></Row>
        <Row label="Alıcı ışığı" help="Dongle üzerindeki LED." {...row("dongleLight")}>{s.dongleLight && <LightEditor light={s.dongleLight} onChange={(l) => set("dongleLight", l)} />}</Row>
        {can("lighting") && s.lighting && <Row label="Mouse ışığı" {...row("lighting")}><LightEditor light={s.lighting} onChange={(l) => set("lighting", l)} /></Row>}
      </>}
      {tab === "dpi" && (can("dpi") ? <DpiEditor s={s} outcome={session.outcomes} set={set} canPick={can("activeStage")} original={session.original?.settings.dpi} /> : <Row label="DPI kademeleri" off />)}
      {tab === "performance" && <>
        <Row label="Polling rate" help="Mouse'un saniyede kaç kez konum bildirdiği. Yüksek değer pili daha hızlı bitirir ve işlemciyi daha çok yorar." {...row("polling")}><Caps label="Polling rate" options={[125, 250, 500, 1000, 2000, 4000, 8000].map((v) => ({ value: v, label: `${v} Hz` })).filter((o) => s.pollingRates.includes(o.value))} value={s.pollingRateHz} onPick={(v) => set("polling", v)} />{s.pollingRates.length > 0 && Math.max(...s.pollingRates) < 8000 && <p className="text-[13px] text-dim">Bu bağlantı en fazla {Math.max(...s.pollingRates)} Hz destekliyor.</p>}</Row>
        <Row label={S.performanceMode.label} help="Sensörü tam hızda tutar, pil daha çabuk biter." {...row("performanceMode")}><OnOff label="Rekabetçi sensör modu" value={s.performanceMode} onPick={(v) => set("performanceMode", v)} /></Row>
        <Row label={S.turboMode.label} help="Sensörü en yüksek kare hızında sabitler, pili hızlı bitirir." {...row("turboMode")}><OnOff label="Turbo sensör modu" value={s.turboMode} onPick={(v) => set("turboMode", v)} /></Row>
        <Row label={S.longRangeMode.label} help="Alıcı uzaktaysa bağlantıyı güçlendirir." {...row("longRangeMode")}><OnOff label="Uzun mesafe modu" value={s.longRangeMode} onPick={(v) => set("longRangeMode", v)} /></Row>
      </>}
      {tab === "sensor" && <>
        <Row label={S.lod.label} help="Mouse'u kaldırınca sensörün okumayı bıraktığı yükseklik." {...row("lod")}><Caps label="LOD" options={s.lods.map((v) => ({ value: v, label: s.lodLabels?.[v] ?? LOD_TEXT[v] }))} value={s.lod} onPick={(v) => set("lod", v)} /></Row>
        <Row label={S.debounce.label} help="Çok düşük değer, eskiyen switch'lerde istemsiz çift tıklamaya yol açabilir." {...row("debounce")}>
          {s.debounceOptions ? <Caps label="Debounce" options={s.debounceOptions.map((v) => ({ value: v, label: `${v} ms` }))} value={s.debounceMs} onPick={(v) => set("debounce", v)} /> : <Slider label="Debounce" value={s.debounceMs ?? 0} min={0} max={s.debounceMax ?? 20} step={1} unit="ms" onCommit={(v) => set("debounce", v)} />}
          {(s.debounceMs ?? 9) < 2 && can("debounce") && <p className="text-[13px] text-amber">Düşük değerdesin. Çift tıklama olursa 4 ms veya üstüne çıkar.</p>}
        </Row>
        <Row label={S.motionSync.label} help="Sensör okumasını USB bildirimiyle eşler." {...row("motionSync")}><OnOff label="Motion sync" value={s.motionSync} onPick={(v) => set("motionSync", v)} /></Row>
        <Row label={S.angleSnapping.label} help="Hareketi düz çizgiye yaklaştırır. FPS oyunlarında genelde kapalı tutulur." {...row("angleSnapping")}><OnOff label="Angle snapping" value={s.angleSnapping} onPick={(v) => set("angleSnapping", v)} /></Row>
        <Row label={S.rippleControl.label} help="Yüksek DPI'da titremeyi yumuşatır, küçük bir gecikme ekler." {...row("rippleControl")}><OnOff label="Ripple control" value={s.rippleControl} onPick={(v) => set("rippleControl", v)} /></Row>
      </>}
      {tab === "buttons" && (can("buttons") ? Object.entries(s.buttons!).map(([b, a]) => (
        <Row key={b} label={actionText(b)}><select className="field w-56" aria-label={`${b} görevi`} value={a} onChange={(e) => set("buttons", { [b]: e.target.value })}>{s.buttonOptions!.map((o) => <option key={o} value={o}>{actionText(o)}</option>)}</select></Row>
      )).concat(<Row key="r" label="Son işlem" outcome={session.outcomes.buttons}>{!session.outcomes.buttons && <p className="text-dim">Henüz değişiklik yok</p>}</Row>) : <Row label="Tuş atamaları" off />)}
      {tab === "profiles" && <ProfilePanel device={device} session={session} />}
    </>
  );
}

function DpiEditor({ s, set, outcome, canPick, original }: { s: MouseState; set(k: MouseSettingKey, v: unknown): void; outcome: LiveSession["outcomes"]; canPick: boolean; original: unknown }) {
  const from = () => s.dpiStages!.map((x, i) => ({ x, y: s.dpiStagesY?.[i] ?? x, color: s.dpiStageColors?.[i] }));
  const [stages, setStages] = useState(from);
  const [split, setSplit] = useState(() => from().some((t) => t.x !== t.y));
  const key = JSON.stringify([s.dpiStages, s.dpiStagesY, s.dpiStageColors]);
  useEffect(() => setStages(from()), [key]);
  const l = s.dpiLimits!, changed = JSON.stringify(stages) !== JSON.stringify(from());
  const edit = (i: number, v: Partial<(typeof stages)[number]>) => setStages(stages.map((t, n) => (n === i ? { ...t, ...v } : t)));
  const problem = S.dpi.check({ stages }, s);
  return (
    <>
      <Row label="DPI kademeleri" help={`${l.min} ile ${l.max} arasında, ${l.step} adımla. En fazla ${l.maxStages} kademe.`} outcome={outcome.dpi}>
        <table className="border-separate border-spacing-x-3 border-spacing-y-2 -ml-3">
          <thead><tr className="text-left text-[13px] text-dim"><th className="font-normal">Aktif</th><th className="font-normal">Renk</th><th className="font-normal">{split ? "X" : "DPI"}</th>{split && <th className="font-normal">Y</th>}<th /></tr></thead>
          <tbody>{stages.map((t, i) => (
            <tr key={i}>
              <td><button type="button" className="cap" aria-label={`${i + 1}. kademeyi seç`} aria-pressed={s.activeDpiStage === i} disabled={!canPick || changed} onClick={() => set("activeStage", i)}>{i + 1}</button></td>
              <td>{t.color && <input type="color" aria-label={`${i + 1}. kademe rengi`} value={t.color} onChange={(e) => edit(i, { color: e.target.value })} />}</td>
              <td><input type="number" className="field w-28" aria-label={`${i + 1}. kademe DPI`} min={l.min} max={l.max} step={l.step} value={t.x} onChange={(e) => edit(i, split ? { x: e.target.valueAsNumber } : { x: e.target.valueAsNumber, y: e.target.valueAsNumber })} /></td>
              {split && <td><input type="number" className="field w-28" aria-label={`${i + 1}. kademe Y ekseni`} min={l.min} max={l.max} step={l.step} value={t.y} onChange={(e) => edit(i, { y: e.target.valueAsNumber })} /></td>}
              <td>{l.countEditable && stages.length > 1 && <button type="button" className="cursor-pointer p-1 text-dim hover:text-red" aria-label={`${i + 1}. kademeyi sil`} onClick={() => setStages(stages.filter((_, n) => n !== i))}><Trash2 size={16} /></button>}</td>
            </tr>))}</tbody>
        </table>
        {changed && problem && <p className="text-[13px] text-red">{problem}</p>}
        <div className="flex gap-3 pb-1">
          <button type="button" className="cap cap-main" disabled={!changed || !!problem} onClick={() => set("dpi", { stages })}>Mouse'a yaz</button>
          {l.countEditable && <button type="button" className="cap flex items-center gap-1.5" disabled={stages.length >= l.maxStages} onClick={() => setStages([...stages, { ...stages.at(-1)! }])}><Plus size={15} />Kademe ekle</button>}
          {original != null && <button type="button" className="cap" onClick={() => set("dpi", original)}>İlk haline döndür</button>}
        </div>
      </Row>
      {s.separateAxes && <Row label="X ve Y ayrı" help="Yatay ve dikey hareket için farklı DPI."><OnOff label="X ve Y ayrı" value={split} onPick={(v) => { setSplit(v); if (!v) setStages(stages.map((t) => ({ ...t, y: t.x }))); }} /></Row>}
      {canPick && <Row label="Aktif kademe" outcome={outcome.activeStage}><p>{(s.activeDpiStage ?? 0) + 1}. kademe, {s.dpi} DPI</p></Row>}
    </>
  );
}
