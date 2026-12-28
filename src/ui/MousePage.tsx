import { dec, pct, tx } from "../core/dil";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { MOUSE_SETTINGS as S, type MouseSettingKey } from "../core/settings";
import { applySetting, type LiveSession } from "../core/store";
import type { Lod, MouseClient, MouseState, Peripheral } from "../core/types";
import { DonglePanel, hasDongle } from "./DonglePanel";
import { Caps, LightEditor, OnOff, Row, Slider, Tabs } from "./parts";
import { ProfilePanel } from "./ProfilePanel";

const TABS = [["general", tx("Genel")], ["dongle", tx("Alıcı")], ["dpi", "DPI"], ["performance", tx("Performans")], ["sensor", tx("Sensör")], ["buttons", tx("Tuşlar")], ["profiles", tx("Profiller")]] as const;
const LOD_TEXT: Record<Lod, string> = { Low: tx("Düşük"), Medium: tx("Orta"), High: tx("Yüksek") };
export const sleepText = (s: number) => (s === 65535 ? tx("Hiç") : s < 60 ? tx("{0} sn", s) : tx("{0} dk", dec(Number((s / 60).toFixed(1)))));

const TR: Record<string, string> = { Left: tx("Sol tuş"), Right: tx("Sağ tuş"), Middle: tx("Tekerlek"), Back: tx("Geri tuşu"), Forward: tx("İleri tuşu"), "Left Click": tx("Sol tık"), "Right Click": tx("Sağ tık"), "Middle Click": tx("Orta tık"), "Back Click": tx("Geri"), "Forward Click": tx("İleri"), "Scroll Up": tx("Yukarı kaydır"), "Scroll Down": tx("Aşağı kaydır"), Disabled: tx("Devre dışı"), "DPI Loop": tx("DPI döngüsü"), "DPI Cycle": tx("DPI döngüsü"), "DPI Up": tx("DPI artır"), "DPI Down": tx("DPI azalt"), "Volume Up": tx("Ses aç"), "Volume Down": tx("Ses kıs"), Mute: tx("Sessiz"), "Play/Pause": tx("Oynat/duraklat"), "Next Track": tx("Sonraki parça"), "Previous Track": tx("Önceki parça"), "Double Click": tx("Çift tık"), "Profile Cycle": tx("Profil değiştir"), "Polling Rate Cycle": tx("Hz değiştir"), "LOD Cycle": tx("LOD değiştir"), Stop: tx("Durdur") };
export const actionText = (a: string) => TR[a] ?? tx(a);
export function MousePage({ device, session }: { device: Peripheral; session: LiveSession }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("general");
  const s = session.status as MouseState, c = session.client as MouseClient;
  const set = (k: MouseSettingKey, v: unknown) => applySetting(device.id, k, v);
  const can = (k: MouseSettingKey) => S[k].can(c, s);
  const row = (k: MouseSettingKey) => ({ outcome: session.outcomes[k], off: !can(k) });
  return (
    <>
      <Tabs tabs={TABS.filter(([id]) => (id !== "dpi" || can("dpi")) && (id !== "dongle" || hasDongle(s)) && (id !== "buttons" || can("buttons")))} tab={tab} onTab={(t) => setTab(t)} />
      <div key={tab} className="tab-in">
      {tab === "general" && <>
        <Row label={tx("Pil")}>{s.batteryPercent == null ? <p className="text-dim">{tx("Cihaz pil bilgisi vermiyor")}</p> : <p className="text-2xl font-semibold">{pct(s.batteryPercent)}{s.charging && <span className="ml-3 text-sm font-normal text-teal">{tx("Şarj oluyor")}</span>}</p>}</Row>
        <Row label={tx("Yazılım sürümü")}><p>{s.firmware.join(", ") || tx("Okunamadı")}</p></Row>
        <Row label={tx("Uyku süresi")} help={tx("Hareketsiz kaldığında pili korumak için kapanma süresi.")} {...row("sleep")}><Caps label={tx("Uyku süresi")} options={(s.sleepOptions ?? []).map((v) => ({ value: v, label: sleepText(v) }))} value={s.sleepSeconds} onPick={(v) => set("sleep", v)} /></Row>
        {can("lighting") && s.lighting && <Row label={tx("Mouse ışığı")} {...row("lighting")}><LightEditor light={s.lighting} onChange={(l) => set("lighting", l)} /></Row>}
        {can("zones") && s.zones!.map((z, i) => <Row key={z.zone} label={tx("{0} ışığı", tx(z.zone))} {...(i === s.zones!.length - 1 ? row("zones") : {})}><LightEditor light={z} onChange={(l) => set("zones", [{ ...l, zone: z.zone }])} /></Row>)}
      </>}
      {tab === "dongle" && <DonglePanel id={device.id} session={session} set={set} row={row} />}
      {tab === "dpi" && (can("dpi") ? <DpiEditor s={s} outcome={session.outcomes} set={set} canPick={can("activeStage")} original={session.original?.settings.dpi} /> : <Row label={tx("DPI kademeleri")} off />)}
      {tab === "performance" && <>
        <Row label={tx("Polling rate")} help={tx("Mouse'un saniyede kaç kez konum bildirdiği. Yüksek değer pili daha hızlı bitirir ve işlemciyi daha çok yorar.")} {...row("polling")}><Caps label={tx("Polling rate")} options={[125, 250, 500, 1000, 2000, 4000, 8000].map((v) => ({ value: v, label: `${v} Hz` })).filter((o) => s.pollingRates.includes(o.value))} value={s.pollingRateHz} onPick={(v) => set("polling", v)} />{s.pollingRates.length > 0 && Math.max(...s.pollingRates) < 8000 && <p className="text-[13px] text-dim">{tx("Bu bağlantı en fazla")}{" "}{Math.max(...s.pollingRates)}{" "}{tx("Hz destekliyor.")}</p>}</Row>
        <Row label={S.performanceMode.label} help={tx("Sensörü tam hızda tutar, pil daha çabuk biter.")} {...row("performanceMode")}><OnOff label={tx("Rekabetçi sensör modu")} value={s.performanceMode} onPick={(v) => set("performanceMode", v)} /></Row>
        <Row label={S.turboMode.label} help={tx("Sensörü en yüksek kare hızında sabitler, pili hızlı bitirir.")} {...row("turboMode")}><OnOff label={tx("Turbo sensör modu")} value={s.turboMode} onPick={(v) => set("turboMode", v)} /></Row>
        <Row label={S.longRangeMode.label} help={tx("Alıcı uzaktaysa bağlantıyı güçlendirir.")} {...row("longRangeMode")}><OnOff label={tx("Uzun mesafe modu")} value={s.longRangeMode} onPick={(v) => set("longRangeMode", v)} /></Row>
      </>}
      {tab === "sensor" && <>
        <Row label={S.lod.label} help={tx("Mouse'u kaldırınca sensörün okumayı bıraktığı yükseklik.")} {...row("lod")}><Caps label={tx("LOD")} options={s.lods.map((v) => ({ value: v, label: s.lodLabels?.[v] ?? LOD_TEXT[v] }))} value={s.lod} onPick={(v) => set("lod", v)} /></Row>
        <Row label={S.debounce.label} help={tx("Çok düşük değer, eskiyen switch'lerde istemsiz çift tıklamaya yol açabilir.")} {...row("debounce")}>
          {s.debounceOptions ? <Caps label={tx("Debounce")} options={s.debounceOptions.map((v) => ({ value: v, label: `${v} ms` }))} value={s.debounceMs} onPick={(v) => set("debounce", v)} /> : <Slider label={tx("Debounce")} value={s.debounceMs ?? 0} min={0} max={s.debounceMax ?? 20} step={1} unit="ms" onCommit={(v) => set("debounce", v)} />}
          {(s.debounceMs ?? 9) < 2 && can("debounce") && <p className="text-[13px] text-amber">{tx("Düşük değerdesin. Çift tıklama olursa 4 ms veya üstüne çıkar.")}</p>}
        </Row>
        <Row label={S.motionSync.label} help={tx("Sensör okumasını USB bildirimiyle eşler.")} {...row("motionSync")}><OnOff label={tx("Motion sync")} value={s.motionSync} onPick={(v) => set("motionSync", v)} /></Row>
        <Row label={S.angleSnapping.label} help={tx("Hareketi düz çizgiye yaklaştırır. FPS oyunlarında genelde kapalı tutulur.")} {...row("angleSnapping")}><OnOff label={tx("Angle snapping")} value={s.angleSnapping} onPick={(v) => set("angleSnapping", v)} /></Row>
        <Row label={S.rippleControl.label} help={tx("Yüksek DPI'da titremeyi yumuşatır, küçük bir gecikme ekler.")} {...row("rippleControl")}><OnOff label={tx("Ripple control")} value={s.rippleControl} onPick={(v) => set("rippleControl", v)} /></Row>
      </>}
      {tab === "buttons" && (can("buttons") ? Object.entries(s.buttons!).map(([b, a]) => (
        <Row key={b} label={actionText(b)}><select className="field w-56" aria-label={tx("{0} görevi", actionText(b))} value={a} onChange={(e) => set("buttons", { [b]: e.target.value })}>{s.buttonOptions!.map((o) => <option key={o} value={o}>{actionText(o)}</option>)}</select></Row>
      )).concat(<Row key="r" label={tx("Son işlem")} outcome={session.outcomes.buttons}>{!session.outcomes.buttons && <p className="text-dim">{tx("Henüz değişiklik yok")}</p>}</Row>) : <Row label={tx("Tuş atamaları")} off />)}
      {tab === "profiles" && <ProfilePanel device={device} session={session} />}
    </div>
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
      <Row label={tx("DPI kademeleri")} help={tx("{0} ile {1} arasında, {2} adımla. En fazla {3} kademe.", l.min, l.max, l.step, l.maxStages)} outcome={outcome.dpi}>
        <table className="border-separate border-spacing-x-3 border-spacing-y-2 -ml-3">
          <thead><tr className="text-left text-[13px] text-dim"><th className="font-normal">{tx("Aktif")}</th><th className="font-normal">{tx("Renk")}</th><th className="font-normal">{split ? "X" : "DPI"}</th>{split && <th className="font-normal">Y</th>}<th /></tr></thead>
          <tbody>{stages.map((t, i) => (
            <tr key={i}>
              <td><button type="button" className="cap" aria-label={tx("{0}. kademeyi seç", i + 1)} aria-pressed={s.activeDpiStage === i} disabled={!canPick || changed} onClick={() => set("activeStage", i)}>{i + 1}</button></td>
              <td>{t.color && <input type="color" aria-label={tx("{0}. kademe rengi", i + 1)} value={t.color} onChange={(e) => edit(i, { color: e.target.value })} />}</td>
              <td><input type="number" className="field w-28" aria-label={tx("{0}. kademe DPI", i + 1)} min={l.min} max={l.max} step={l.step} value={t.x} onChange={(e) => edit(i, split ? { x: e.target.valueAsNumber } : { x: e.target.valueAsNumber, y: e.target.valueAsNumber })} /></td>
              {split && <td><input type="number" className="field w-28" aria-label={tx("{0}. kademe Y ekseni", i + 1)} min={l.min} max={l.max} step={l.step} value={t.y} onChange={(e) => edit(i, { y: e.target.valueAsNumber })} /></td>}
              <td>{l.countEditable && stages.length > 1 && <button type="button" className="cursor-pointer p-1 text-dim hover:text-red" aria-label={tx("{0}. kademeyi sil", i + 1)} onClick={() => setStages(stages.filter((_, n) => n !== i))}><Trash2 size={16} /></button>}</td>
            </tr>))}</tbody>
        </table>
        {changed && problem && <p className="text-[13px] text-red">{problem}</p>}
        <div className="flex gap-3 pb-1">
          <button type="button" className="cap cap-main" disabled={!changed || !!problem} onClick={() => set("dpi", { stages })}>{tx("Mouse'a yaz")}</button>
          {l.countEditable && <button type="button" className="cap flex items-center gap-1.5" disabled={stages.length >= l.maxStages} onClick={() => setStages([...stages, { ...stages.at(-1)! }])}><Plus size={15} />{tx("Kademe ekle")}</button>}
          {original != null && <button type="button" className="cap" onClick={() => set("dpi", original)}>{tx("İlk haline döndür")}</button>}
        </div>
      </Row>
      {s.separateAxes && <Row label={tx("X ve Y ayrı")} help={tx("Yatay ve dikey hareket için farklı DPI.")}><OnOff label={tx("X ve Y ayrı")} value={split} onPick={(v) => { setSplit(v); if (!v) setStages(stages.map((t) => ({ ...t, y: t.x }))); }} /></Row>}
      {canPick && <Row label={tx("Aktif kademe")} outcome={outcome.activeStage}><p>{tx("{0}. kademe, {1} DPI", (s.activeDpiStage ?? 0) + 1, s.dpi)}</p></Row>}
    </>
  );
}
