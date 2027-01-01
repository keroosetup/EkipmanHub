import { useState } from "react";
import { tx } from "../../shared/i18n";
import { keyId, keyLabel } from "../../shared/keys";
import type { Device, KeyboardClient, KeyboardState, SocdMode } from "../../shared/types";
import type { LiveSession } from "../../state/hub";
import { applyKeys, applySetting, previewLight } from "../../state/sessions";
import { KEYBOARD_SETTINGS as S, type KeyboardSettingKey } from "../../state/settings/keyboard";
import { Caps, Labelled, OnOff, Result, Row, type Option, type RowProps } from "../parts/basic";
import { LightEditor } from "../parts/LightEditor";
import { Slider } from "../parts/Slider";
import { Tabs } from "../parts/Tabs";
import { sleepText } from "../text";
import { WindowsTab } from "./BasicPanel";
import { KeyBoard } from "./KeyBoard";
import { ProfilePanel } from "./ProfilePanel";

const TABS = [
  ["keys", tx("Tuş hassasiyeti")],
  ["advanced", "SOCD"],
  ["light", tx("Aydınlatma")],
  ["performance", tx("Performans")],
  ["windows", "Windows"],
  ["profiles", tx("Profiller")],
] as const;
type Tab = (typeof TABS)[number][0];
export type KeyboardSession = Extract<LiveSession, { kind: "keyboard" }>;
type Picked = ReadonlySet<string>;
interface Tools {
  id: string;
  session: KeyboardSession;
  s: KeyboardState;
  client: KeyboardClient | null;
  set(key: KeyboardSettingKey, value: unknown): Promise<boolean>;
  row(key: KeyboardSettingKey): Pick<RowProps, "outcome" | "off">;
}
const hasKeys = (c: KeyboardClient | null): boolean => !!(c?.readKey || c?.readKeys);

/** Klavyedeki yer → tuşun adı. */
function labelsOf(matrix: readonly (readonly number[])[] | null): ReadonlyMap<string, string> {
  const labels = new Map<string, string>();
  for (const [r, row] of (matrix ?? []).entries()) for (const [c, code] of row.entries()) if (code) labels.set(keyId(r, c), keyLabel(code));
  return labels;
}
export function KeyboardPage({ device, session }: { device: Device; session: KeyboardSession }) {
  const { client, status: s } = session;
  const [tab, setTab] = useState<Tab>(() => (hasKeys(client) ? "keys" : s.light ? "light" : "performance"));
  const [picked, setPicked] = useState<Picked>(new Set());
  const can = (key: KeyboardSettingKey): boolean => !!client && S[key].can(client, s);
  const tools: Tools = {
    id: device.id,
    session,
    s,
    client,
    set: (key, value) => applySetting(device.id, key, value),
    row: (key) => ({ outcome: session.outcomes[key], off: !can(key) }),
  };
  const shown: Partial<Record<Tab, boolean>> = { keys: hasKeys(client), advanced: can("socd"), light: can("light") || !!client?.setKeyColor };
  const tabs = TABS.filter(([id]) => shown[id] !== false);
  const open = tabs.some(([id]) => id === tab) ? tab : "performance";
  const showMap = open === "keys" || open === "advanced" || (open === "light" && !!client?.setKeyColor);
  const labels = labelsOf(s.matrix);
  return (
    <>
      <Tabs<Tab> tabs={tabs} tab={open} onTab={setTab} />
      {showMap && s.matrix && <KeyMap matrix={s.matrix} session={session} labels={labels} picked={picked} setPicked={setPicked} colors={open === "light"} />}
      <div key={open} className="tab-in">
        {open === "keys" && <Travel picked={picked} {...tools} />}
        {open === "advanced" && <Socd labels={labels} picked={picked} setPicked={setPicked} {...tools} />}
        {open === "light" && <Lighting picked={picked} {...tools} />}
        {open === "performance" && <Performance {...tools} />}
        {open === "windows" && <WindowsTab kind="keyboard" />}
        {open === "profiles" && <ProfilePanel device={device} session={session} />}
      </div>
    </>
  );
}

const byName = (labels: ReadonlyMap<string, string>, ...names: readonly string[]): string[] => [...labels].flatMap(([id, name]) => (names.includes(name) ? [id] : []));
interface MapProps {
  matrix: number[][];
  session: KeyboardSession;
  labels: ReadonlyMap<string, string>;
  picked: Picked;
  setPicked(picked: Picked): void;
  colors: boolean;
}
/** Klavye haritası ve hızlı seçim düğmeleri. */
function KeyMap({ matrix, session, labels, picked, setPicked, colors }: MapProps) {
  return (
    <div className="pt-5">
      <KeyBoard matrix={matrix} keys={session.keys} picked={picked} setPicked={setPicked} colors={colors} />
      <div className="mt-4 flex flex-wrap items-center gap-2 pb-1">
        <button type="button" className="cap" onClick={() => setPicked(new Set(labels.keys()))}>
          {tx("Tüm tuşlar")}
        </button>
        <button type="button" className="cap" onClick={() => setPicked(new Set(byName(labels, "W", "A", "S", "D")))}>
          {tx("WASD")}
        </button>
        {matrix.map((row, r) => (
          <button key={r} type="button" className="cap" onClick={() => setPicked(new Set(row.flatMap((code, c) => (code ? [keyId(r, c)] : []))))}>
            {tx("{0}. satır", r + 1)}
          </button>
        ))}
        <button type="button" className="cap" disabled={!picked.size} onClick={() => setPicked(new Set())}>
          {tx("Seçimi kaldır")}
        </button>
        <span className="ml-2 text-dim">{picked.size ? tx("{0} tuş seçili", picked.size) : tx("Tuşa tıkla veya sürükleyerek seç")}</span>
      </div>
    </div>
  );
}

function Travel({ picked, ...tools }: Tools & { picked: Picked }) {
  const { s, set, row } = tools;
  const zone = s.deadZone;
  const sides = [
    { side: "top", text: tx("Üst"), label: tx("Üst ölü bölge") },
    { side: "bottom", text: tx("Alt"), label: tx("Alt ölü bölge") },
  ] as const;
  return (
    <>
      <KeyEditor key={[...picked].join()} picked={[...picked]} {...tools} />
      <Row label={S.deadZone.label} help={tx("Tuşun en üstünde ve en altında yok sayılan mesafe. Titreşimle istemsiz basmayı önler.")} {...row("deadZone")}>
        {zone &&
          sides.map(({ side, text, label }) => (
            <Labelled key={side} label={text} narrow="w-10">
              <Slider label={label} value={zone[side]} min={0} max={0.5} step={0.05} digits={2} unit="mm" onCommit={(v) => set("deadZone", { ...zone, [side]: v })} />
            </Labelled>
          ))}
      </Row>
    </>
  );
}
/** Ondalık basamak: 0,05 mm adımda iki, 0,1 mm adımda bir. */
const digitsOf = (step: number): number => (step < 0.1 ? 2 : 1);
const DEFAULT_TRAVEL = 1.2;
const DEFAULT_TRIGGER = { enabled: true, press: 0.3, release: 0.3 };
/** Seçili tuşların ayarı: ilk seçilen tuşun değerleriyle açılır, "yaz" deyince hepsine yazılır. */
function KeyEditor({ id, picked, session, s }: Tools & { picked: string[] }) {
  const first = session.keys[picked[0] ?? ""];
  const { travelLimits, rtLimits } = s;
  const inside = (n: number): number => Math.min(rtLimits.max, Math.max(rtLimits.min, n));
  const [travel, setTravel] = useState(first?.travel ?? DEFAULT_TRAVEL);
  const [rt, setRt] = useState(() => {
    const from = first?.rt ?? DEFAULT_TRIGGER;
    return { ...from, press: inside(from.press), release: inside(from.release) };
  });
  const mode = s.rtMode ?? "full";
  const trigger = { min: rtLimits.min, max: rtLimits.max, step: rtLimits.step, digits: digitsOf(rtLimits.step), unit: "mm" };
  return (
    <>
      <Row label={tx("Tetiklenme mesafesi")} help={tx("Tuşun ne kadar inince basılmış sayılacağı. Düşük değer daha hızlı, yüksek değer yanlış basmaya karşı daha güvenli.")}>
        <Slider label={tx("Tetiklenme mesafesi")} value={travel} min={travelLimits.min} max={travelLimits.max} step={travelLimits.step} digits={digitsOf(travelLimits.step)} unit="mm" onCommit={setTravel} />
      </Row>
      {mode === "full" && (
        <Row label={tx("Rapid trigger")} help={tx("Tuş, tamamen kalkmasını beklemeden yön değiştirdiği anda bırakılır ve yeniden basılır.")}>
          <OnOff label={tx("Rapid trigger")} value={rt.enabled} onPick={(enabled) => setRt({ ...rt, enabled })} />
          {rt.enabled && (
            <>
              <Labelled label={tx("Basım")} narrow="w-16">
                <Slider {...trigger} label={tx("Basım hassasiyeti")} value={rt.press} onCommit={(press) => setRt({ ...rt, press })} />
              </Labelled>
              <Labelled label={tx("Bırakma")} narrow="w-16">
                <Slider {...trigger} label={tx("Bırakma hassasiyeti")} value={rt.release} onCommit={(release) => setRt({ ...rt, release })} />
              </Labelled>
            </>
          )}
        </Row>
      )}
      {mode === "single" && (
        <Row label={tx("Rapid trigger")} help={tx("Tuşun yeniden basılmış veya bırakılmış sayılması için gereken hareket.")}>
          <Slider {...trigger} label={tx("Rapid trigger mesafesi")} value={rt.press} onCommit={(v) => setRt({ enabled: true, press: v, release: v })} />
        </Row>
      )}
      <div className="flex items-center gap-4 py-4">
        <button type="button" className="cap cap-main" disabled={!picked.length} onClick={() => void applyKeys(id, picked, mode === "none" ? { travel } : { travel, rt })}>
          {picked.length ? tx("{0} tuşa yaz", picked.length) : tx("Önce tuş seç")}
        </button>
        <Result o={session.outcomes.keys} />
      </div>
    </>
  );
}

function Lighting({ id, picked, session, s, client, set, row }: Tools & { picked: Picked }) {
  const { light } = s;
  return (
    <>
      <Row label={tx("Tuş rengi")} help={tx("Önce tuşları seç, sonra rengi ver.")} outcome={session.outcomes.keys} off={!client?.setKeyColor}>
        <PaintKeys id={id} picked={[...picked]} />
      </Row>
      <Row label={tx("Efekt")} {...row("light")}>
        {light && (
          <LightEditor
            light={light}
            onChange={(l) => set("light", { ...light, ...l })}
            onPreview={client?.previewLight && ((l) => previewLight(id, l))}
            extra={
              light.directions && (
                <Labelled label={tx("Yön")}>
                  <Caps label={tx("Efekt yönü")} options={light.directions.map((d) => ({ value: d, label: tx(d) }))} value={light.direction} onPick={(direction) => void set("light", { ...light, direction })} />
                </Labelled>
              )
            }
          />
        )}
      </Row>
    </>
  );
}
const FIRST_COLOR = "#5fb3a8";
function PaintKeys({ id, picked }: { id: string; picked: string[] }) {
  const [color, setColor] = useState(FIRST_COLOR);
  return (
    <div className="flex items-center gap-3 pb-1">
      <input type="color" aria-label={tx("Tuş rengi")} value={color} onChange={(e) => setColor(e.target.value)} />
      <button type="button" className="cap" disabled={!picked.length} onClick={() => void applyKeys(id, picked, { color })}>
        {picked.length ? tx("{0} tuşu boya", picked.length) : tx("Önce tuş seç")}
      </button>
    </div>
  );
}

function Performance({ s, set, row }: Tools) {
  return (
    <>
      <Row label={S.polling.label} help={tx("Yüksek hız gecikmeyi azaltır, işlemciyi biraz daha yorar.")} {...row("polling")}>
        <Caps label={tx("Polling")} options={(s.pollingRates ?? []).map((v) => ({ value: v, label: `${v} Hz` }))} value={s.pollingRateHz} onPick={(v) => void set("polling", v)} />
      </Row>
      <Row label={S.gameMode.label} {...row("gameMode")}>
        <OnOff label={tx("Oyun modu")} value={s.gameMode} onPick={(v) => void set("gameMode", v)} />
      </Row>
      <Row label={S.sleep.label} {...row("sleep")}>
        <Caps label={tx("Uyku süresi")} options={(s.sleepOptions ?? []).map((v) => ({ value: v, label: sleepText(v) }))} value={s.sleepSeconds} onPick={(v) => void set("sleep", v)} />
      </Row>
      <Row label={tx("Yazılım sürümü")}>
        <p>{s.firmware.join(", ") || tx("Okunamadı")}</p>
      </Row>
    </>
  );
}

const SOCD_MODES: readonly Option<SocdMode>[] = [
  { value: "last", label: tx("Son basılan") },
  { value: "neutral", label: tx("Nötr") },
  { value: "first", label: tx("İlk basılan") },
];
interface SocdProps extends Tools {
  labels: ReadonlyMap<string, string>;
  picked: Picked;
  setPicked(picked: Picked): void;
}
function Socd({ s, set, row, labels, picked, setPicked }: SocdProps) {
  const pairs = s.socd ?? [];
  const used = new Set(pairs.flatMap((p) => [p.a, p.b]));
  const [first, second, ...more] = picked;
  const [keyA] = byName(labels, "A");
  const [keyD] = byName(labels, "D");
  const two = first && second && !more.length ? ([first, second] as const) : null;
  const add = (a: string, b: string): void => {
    void set("socd", [...pairs, { a, b, mode: "last" }]);
    setPicked(new Set());
  };
  const help = (
    <>
      {tx("Karşılıklı iki tuşa aynı anda basınca hangisinin geçerli olacağı.")}{" "}
      <span className="text-amber">{tx("Bazı oyunlar (örneğin CS2) bu özelliği yasaklıyor, açmadan önce oynadığın oyunun kuralına bak.")}</span>
    </>
  );
  return (
    <Row label={tx("SOCD / Snap Tap")} help={help} {...row("socd")}>
      {pairs.map((p, i) => (
        <div key={p.a + p.b} className="flex flex-wrap items-center gap-4">
          <b className="w-16">
            {labels.get(p.a)} / {labels.get(p.b)}
          </b>
          <Caps
            label={tx("Öncelik")}
            options={SOCD_MODES}
            value={p.mode}
            onPick={(mode) =>
              void set(
                "socd",
                pairs.map((x, n) => (n === i ? { ...x, mode } : x)),
              )
            }
          />
          <button
            type="button"
            className="cursor-pointer text-dim hover:text-red"
            onClick={() =>
              void set(
                "socd",
                pairs.filter((_, n) => n !== i),
              )
            }
          >
            {tx("Sil")}
          </button>
        </div>
      ))}
      <div className="flex gap-3 pb-1">
        <button type="button" className="cap" disabled={!two || two.some((k) => used.has(k))} onClick={() => two && add(...two)}>
          {two ? tx("{0} / {1} çiftini ekle", labels.get(two[0]), labels.get(two[1])) : tx("Çift için iki tuş seç")}
        </button>
        {keyA && keyD && !used.has(keyA) && !used.has(keyD) && (
          <button type="button" className="cap" onClick={() => add(keyA, keyD)}>
            {tx("A / D ekle")}
          </button>
        )}
      </div>
    </Row>
  );
}
