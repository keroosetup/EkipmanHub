import { useState } from "react";
import { pct, tx } from "../../shared/i18n";
import type { Device, MouseState } from "../../shared/types";
import type { LiveSession } from "../../state/hub";
import { applySetting } from "../../state/sessions";
import { MOUSE_SETTINGS as S, type MouseSettingKey } from "../../state/settings/mouse";
import { Caps, OnOff, Row, type RowProps } from "../parts/basic";
import { LightEditor } from "../parts/LightEditor";
import { Slider } from "../parts/Slider";
import { Tabs } from "../parts/Tabs";
import { actionText, LOD_TEXT, sleepText } from "../text";
import { WindowsTab } from "./BasicPanel";
import { DonglePanel, hasDongle } from "./DonglePanel";
import { DpiEditor } from "./DpiEditor";
import { ProfilePanel } from "./ProfilePanel";

const TABS = [
  ["general", tx("Genel")],
  ["dongle", tx("Alıcı")],
  ["dpi", "DPI"],
  ["performance", tx("Performans")],
  ["sensor", tx("Sensör")],
  ["buttons", tx("Tuşlar")],
  ["windows", "Windows"],
  ["profiles", tx("Profiller")],
] as const;
type Tab = (typeof TABS)[number][0];
export type MouseSession = Extract<LiveSession, { kind: "mouse" }>;
/** Sekmelerin ortak kullandığı yazma ve gösterme işleri. */
export interface MouseTools {
  session: MouseSession;
  set(key: MouseSettingKey, value: unknown): Promise<boolean>;
  can(key: MouseSettingKey): boolean;
  /** Ayarın sonucu ve bu cihazda olup olmadığı. */
  row(key: MouseSettingKey): Pick<RowProps, "outcome" | "off">;
}

export function MousePage({ device, session }: { device: Device; session: MouseSession }) {
  const [tab, setTab] = useState<Tab>("general");
  const { client, status: s } = session;
  const can = (key: MouseSettingKey): boolean => !!client && S[key].can(client, s);
  const tools: MouseTools = {
    session,
    can,
    set: (key, value) => applySetting(device.id, key, value),
    row: (key) => ({ outcome: session.outcomes[key], off: !can(key) }),
  };
  const shown: Partial<Record<Tab, boolean>> = { dpi: can("dpi"), dongle: hasDongle(s), buttons: can("buttons") };
  const tabs = TABS.filter(([id]) => shown[id] !== false);
  // Alıcı çıkarılınca kaybolan sekmede boş ekran kalmasın.
  const open = tabs.some(([id]) => id === tab) ? tab : "general";
  return (
    <>
      <Tabs<Tab> tabs={tabs} tab={open} onTab={setTab} />
      {s.blind && <p className="mt-4 max-w-[75ch] text-[13px] text-dim">{tx("Bu mouse ayarlarını geri bildirmiyor. Burada bu uygulamadan en son yazdığın değerler görünür; hiç yazmadıysan fabrika ayarı varsayılır.")}</p>}
      <div key={open} className="tab-in">
        {open === "general" && <General s={s} {...tools} />}
        {open === "dongle" && <DonglePanel id={device.id} {...tools} />}
        {open === "dpi" && <DpiEditor s={s} {...tools} />}
        {open === "performance" && <Performance s={s} {...tools} />}
        {open === "sensor" && <Sensor s={s} {...tools} />}
        {open === "buttons" && <Buttons s={s} {...tools} />}
        {open === "windows" && <WindowsTab kind="mouse" />}
        {open === "profiles" && <ProfilePanel device={device} session={session} />}
      </div>
    </>
  );
}
type TabProps = MouseTools & { s: MouseState };

function General({ s, set, can, row }: TabProps) {
  const zones = can("zones") ? (s.zones ?? []) : [];
  return (
    <>
      <Row label={tx("Pil")}>
        {s.batteryPercent == null ? (
          <p className="text-dim">{tx("Cihaz pil bilgisi vermiyor")}</p>
        ) : (
          <p className="text-2xl font-semibold">
            {pct(s.batteryPercent)}
            {s.charging && <span className="ml-3 text-sm font-normal text-teal">{tx("Şarj oluyor")}</span>}
          </p>
        )}
      </Row>
      <Row label={tx("Yazılım sürümü")}>
        <p>{s.firmware.join(", ") || tx("Okunamadı")}</p>
      </Row>
      <Row label={tx("Uyku süresi")} help={tx("Hareketsiz kaldığında pili korumak için kapanma süresi.")} {...row("sleep")}>
        <Caps label={tx("Uyku süresi")} options={(s.sleepOptions ?? []).map((v) => ({ value: v, label: sleepText(v) }))} value={s.sleepSeconds} onPick={(v) => void set("sleep", v)} />
      </Row>
      {s.lighting && (
        <Row label={tx("Mouse ışığı")} {...row("lighting")}>
          <LightEditor light={s.lighting} onChange={(l) => set("lighting", l)} />
        </Row>
      )}
      {zones.map((z, i) => (
        <Row key={z.zone} label={tx("{0} ışığı", tx(z.zone))} {...(i === zones.length - 1 ? row("zones") : {})}>
          <LightEditor light={z} onChange={(l) => set("zones", [{ ...l, zone: z.zone }])} />
        </Row>
      ))}
    </>
  );
}
const RATES = [125, 250, 500, 1000, 2000, 4000, 8000];
function Performance({ s, set, row }: TabProps) {
  const top = Math.max(0, ...s.pollingRates);
  return (
    <>
      <Row label={tx("Polling rate")} help={tx("Mouse'un saniyede kaç kez konum bildirdiği. Yüksek değer pili daha hızlı bitirir ve işlemciyi daha çok yorar.")} {...row("polling")}>
        <Caps label={tx("Polling rate")} options={RATES.filter((v) => s.pollingRates.includes(v)).map((v) => ({ value: v, label: `${v} Hz` }))} value={s.pollingRateHz} onPick={(v) => void set("polling", v)} />
        {top > 0 && top < 8000 && (
          <p className="text-[13px] text-dim">
            {tx("Bu bağlantı en fazla")} {top} {tx("Hz destekliyor.")}
          </p>
        )}
      </Row>
      <Row label={S.performanceMode.label} help={tx("Sensörü tam hızda tutar, pil daha çabuk biter.")} {...row("performanceMode")}>
        <OnOff label={tx("Rekabetçi sensör modu")} value={s.performanceMode} onPick={(v) => void set("performanceMode", v)} />
      </Row>
      <Row label={S.turboMode.label} help={tx("Sensörü en yüksek kare hızında sabitler, pili hızlı bitirir.")} {...row("turboMode")}>
        <OnOff label={tx("Turbo sensör modu")} value={s.turboMode} onPick={(v) => void set("turboMode", v)} />
      </Row>
      <Row label={S.longRangeMode.label} help={tx("Alıcı uzaktaysa bağlantıyı güçlendirir.")} {...row("longRangeMode")}>
        <OnOff label={tx("Uzun mesafe modu")} value={s.longRangeMode} onPick={(v) => void set("longRangeMode", v)} />
      </Row>
    </>
  );
}
const RISKY_DEBOUNCE = 2;
function Sensor({ s, set, can, row }: TabProps) {
  const debounce = s.debounceMs ?? 0;
  return (
    <>
      <Row label={S.lod.label} help={tx("Mouse'u kaldırınca sensörün okumayı bıraktığı yükseklik.")} {...row("lod")}>
        <Caps label={tx("LOD")} options={s.lods.map((v) => ({ value: v, label: s.lodLabels?.[v] ?? LOD_TEXT[v] }))} value={s.lod} onPick={(v) => void set("lod", v)} />
      </Row>
      <Row label={S.debounce.label} help={tx("Çok düşük değer, eskiyen switch'lerde istemsiz çift tıklamaya yol açabilir.")} {...row("debounce")}>
        {s.debounceOptions ? (
          <Caps label={tx("Debounce")} options={s.debounceOptions.map((v) => ({ value: v, label: `${v} ms` }))} value={s.debounceMs} onPick={(v) => void set("debounce", v)} />
        ) : (
          <Slider label={tx("Debounce")} value={debounce} min={0} max={s.debounceMax ?? 20} step={1} unit="ms" onCommit={(v) => set("debounce", v)} />
        )}
        {can("debounce") && debounce < RISKY_DEBOUNCE && <p className="text-[13px] text-amber">{tx("Düşük değerdesin. Çift tıklama olursa 4 ms veya üstüne çıkar.")}</p>}
      </Row>
      <Row label={S.motionSync.label} help={tx("Sensör okumasını USB bildirimiyle eşler.")} {...row("motionSync")}>
        <OnOff label={tx("Motion sync")} value={s.motionSync} onPick={(v) => void set("motionSync", v)} />
      </Row>
      <Row label={S.angleSnapping.label} help={tx("Hareketi düz çizgiye yaklaştırır. FPS oyunlarında genelde kapalı tutulur.")} {...row("angleSnapping")}>
        <OnOff label={tx("Angle snapping")} value={s.angleSnapping} onPick={(v) => void set("angleSnapping", v)} />
      </Row>
      <Row label={S.rippleControl.label} help={tx("Yüksek DPI'da titremeyi yumuşatır, küçük bir gecikme ekler.")} {...row("rippleControl")}>
        <OnOff label={tx("Ripple control")} value={s.rippleControl} onPick={(v) => void set("rippleControl", v)} />
      </Row>
    </>
  );
}
function Buttons({ s, set, session }: TabProps) {
  const { buttons: outcome } = session.outcomes;
  return (
    <>
      {Object.entries(s.buttons ?? {}).map(([button, action]) => (
        <Row key={button} label={actionText(button)}>
          <select className="field w-56" aria-label={tx("{0} görevi", actionText(button))} value={action} onChange={(e) => void set("buttons", { [button]: e.target.value })}>
            {(s.buttonOptions ?? []).map((option) => (
              <option key={option} value={option}>
                {actionText(option)}
              </option>
            ))}
          </select>
        </Row>
      ))}
      <Row label={tx("Son işlem")} outcome={outcome}>
        {!outcome && <p className="text-dim">{tx("Henüz değişiklik yok")}</p>}
      </Row>
    </>
  );
}
