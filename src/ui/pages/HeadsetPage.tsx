import { useEffect, useState } from "react";
import { tx } from "../../shared/i18n";
import type { Device } from "../../shared/types";
import { notify } from "../../state/hub";
import { endpointOf, plainLabel, soundKey } from "../../sound/endpoints";
import { gainsFor, setGains } from "../../sound/engine";
import { BANDS, EQ_LIMIT, gainsOf, isFlat, MODES, modeOf, PRESETS, type ModeId } from "../../sound/modes";
import { useSound } from "../../sound/store";
import { Caps, Row } from "../parts/basic";
import { Tabs } from "../parts/Tabs";
import { AtLogin } from "./AtLogin";
import { AudioTest } from "./AudioTest";
import { AutoMode } from "./AutoMode";
import { MicPanel } from "./MicPanel";

const TABS = [
  ["mode", tx("Ses modu")],
  ["mic", tx("Mikrofon")],
  ["eq", tx("Ekolayzer")],
  ["test", tx("Ses testi")],
] as const;
type Tab = (typeof TABS)[number][0];
const frequency = (hz: number): string => (hz >= 1000 ? `${hz / 1000}k` : String(hz));

export function HeadsetPage({ device }: { device: Device }) {
  const [tab, setTab] = useState<Tab>("mode");
  /** Çubukların durumu ve şu an gerçekten çalışan ayar. */
  const [gains, setBars] = useState<number[]>(() => gainsFor(device));
  const [live, setLive] = useState<number[]>(gains);
  const [mic, setMic] = useState<string | null>(null);
  const on = useSound((s) => s.on === soundKey(device));
  const auto = useSound((s) => s.auto);
  useEffect(() => {
    let here = true;
    void navigator.mediaDevices?.enumerateDevices().then((list) => {
      if (here) setMic(endpointOf(device, "audioinput", list)?.label ?? null);
    });
    return () => {
      here = false;
    };
  }, [device]);

  const apply = async (next: number[]): Promise<void> => {
    setBars(next);
    const problem = await setGains(device, next);
    if (problem) {
      notify(problem, "bad");
      return;
    }
    setLive(next);
    notify(isFlat(next) ? tx("Ses modu kapatıldı.") : tx("Ses ayarı uygulandı."));
  };
  // Mod açıkken çubukları oynatmak sesi anında değiştirir.
  const slide = async (next: number[]): Promise<void> => {
    setBars(next);
    if (!on || isFlat(next)) return;
    const problem = await setGains(device, next);
    if (!problem) setLive(next);
  };
  const playing = auto ? gainsOf(auto.mode) : on ? live : gainsOf("off");
  return (
    <>
      <Tabs<Tab> tabs={TABS.filter(([id]) => id !== "mic" || mic !== null)} tab={tab} onTab={setTab} />
      <div key={tab} className="tab-in">
        {tab === "mode" && (
          <>
            <ModeRow on={on} mode={modeOf(playing)} onPick={(id) => void apply(gainsOf(id))} />
            <AutoMode />
            <AtLogin />
          </>
        )}
        {tab === "mic" && mic !== null && <MicPanel key={plainLabel(mic)} label={mic} />}
        {tab === "eq" && <Equalizer on={on} gains={gains} onSlide={(next) => void slide(next)} onApply={(next) => void apply(next)} />}
        {tab === "test" && <AudioTest eq={gains} device={device} />}
      </div>
    </>
  );
}

function SoundProblem({ on }: { on: boolean }) {
  const busy = useSound((s) => s.busy);
  const problem = useSound((s) => s.problem);
  if (on || busy || !problem) return null;
  return (
    <p role="status" className="mt-2 max-w-[62ch] text-amber">
      {problem}
    </p>
  );
}
function ModeRow({ on, mode, onPick }: { on: boolean; mode: ModeId | undefined; onPick(id: ModeId): void }) {
  const busy = useSound((s) => s.busy);
  const flow = useSound((s) => s.flow);
  const help = MODES.find((m) => m.id === mode)?.help ?? tx("Şu an kendi ekolayzer ayarın çalışıyor.");
  return (
    <Row label={tx("Ses modu")} help={tx("Seçtiğin mod bütün oyunlarda, filmlerde ve müzikte geçerli olur.")}>
      <Caps label={tx("Ses modu")} disabled={busy} options={MODES.map((m) => ({ value: m.id, label: m.name }))} value={mode} onPick={onPick} />
      <p className="mt-2 text-dim">{busy ? tx("Ses modu açılıyor…") : help}</p>
      <SoundProblem on={on} />
      {on && (
        <p className="mt-2 max-w-[62ch] text-dim">
          {tx("Mod açıkken Windows'un ses listesinde başka bir çıkış seçili ve sessiz görünür, bu normal: ses kulaklığına uygulamanın içinden gelir. Kapatınca eski haline döner.")}
        </p>
      )}
      {on && flow === "ok" && (
        <p role="status" className="mt-2">
          {tx("Ses kulaklığına ulaşıyor.")}
        </p>
      )}
      {on && flow === "lost" && (
        <p role="status" className="mt-2 max-w-[62ch] text-amber">
          {tx("Ses alınıyor ama kulaklığın çıkışından geçmiyor. Modu kapatıp yeniden aç.")}
        </p>
      )}
    </Row>
  );
}
function Equalizer({ on, gains, onSlide, onApply }: { on: boolean; gains: readonly number[]; onSlide(gains: number[]): void; onApply(gains: number[]): void }) {
  const busy = useSound((s) => s.busy);
  const preset = PRESETS.find((p) => p.gains.every((g, i) => g === gains[i]));
  return (
    <Row label={tx("Ekolayzer")} help={tx("Hazır bir ayar seç veya çubukları kendin oynat.")}>
      <Caps
        label={tx("Hazır ayarlar")}
        options={PRESETS.map((p) => ({ value: p.name, label: p.name }))}
        value={preset?.name}
        onPick={(name) => {
          const next = PRESETS.find((p) => p.name === name);
          if (next) onSlide([...next.gains]);
        }}
      />
      <div className="mt-3 flex gap-1.5">
        {BANDS.map((band, i) => {
          const gain = gains[i] ?? 0;
          return (
            <label key={band} className="flex w-12 flex-col items-center gap-2">
              <output className="text-[13px]">
                {gain > 0 ? "+" : ""}
                {gain}
              </output>
              <input
                type="range"
                min={-EQ_LIMIT}
                max={EQ_LIMIT}
                step={1}
                value={gain}
                aria-label={`${band} Hz`}
                className="h-40 w-5"
                style={{ writingMode: "vertical-lr", direction: "rtl" }}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  onSlide(gains.map((g, n) => (n === i ? value : g)));
                }}
              />
              <span className="text-[13px] text-dim">{frequency(band)}</span>
            </label>
          );
        })}
      </div>
      <div className="mt-2 flex gap-3 pb-1">
        <button type="button" className="cap cap-main" disabled={busy} onClick={() => onApply([...gains])}>
          {tx("Tüm seslere uygula")}
        </button>
        <button type="button" className="cap" disabled={busy || !on} onClick={() => onApply(gainsOf("off"))}>
          {tx("Ekolayzeri kapat")}
        </button>
      </div>
      <SoundProblem on={on} />
    </Row>
  );
}
