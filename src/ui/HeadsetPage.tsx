import { tx } from "../core/dil";
import { useEffect, useState } from "react";
import { MODES, plainLabel, savedEq } from "../core/audio";
import { endpointOf, modeOf, setGains as send, soundKey, useSound } from "../core/engine";
import { BANDS, EQ_LIMIT, PRESETS } from "../core/eq";
import { notify } from "../core/store";
import type { Peripheral } from "../core/types";
import { AutoMode } from "./AutoMode";
import { AtLogin, MicPanel } from "./MicPanel";
import { Caps, Row, Tabs } from "./parts";
import { AudioTest } from "./tests/TestsPage";

const f = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n));
const TABS = [["mode", tx("Ses modu")], ["mic", tx("Mikrofon")], ["eq", tx("Ekolayzer")], ["test", tx("Ses testi")]] as const;
export function HeadsetPage({ device }: { device: Peripheral }) {
  const start = () => savedEq()[soundKey(device)]?.gains ?? [...MODES[0]!.gains];
  const [gains, setGains] = useState<number[]>(start), [live, setLive] = useState<number[]>(start), [tab, setTab] = useState<(typeof TABS)[number][0]>("mode"), [micLabel, setMic] = useState<string | null>(null);
  const on = useSound((s) => s.on === soundKey(device)), busy = useSound((s) => s.busy), problem = useSound((s) => s.problem), auto = useSound((s) => s.auto), flow = useSound((s) => s.flow);
  useEffect(() => { void navigator.mediaDevices?.enumerateDevices().then((l) => setMic(endpointOf(device, "audioinput", l)?.label ?? null)); }, [device.id]);
  const now = auto ? MODES.find((m) => m.id === auto.mode)!.gains : on ? live : MODES[0]!.gains, mode = modeOf(now), preset = PRESETS.find((p) => p.gains.every((g, i) => g === gains[i]))?.name;
  const apply = async (next: number[]) => { setGains(next); const bad = await send(device, next); if (bad) return notify(bad, "bad"); setLive(next); notify(next.every((g) => g === 0) ? tx("Ses modu kapatıldı.") : tx("Ses ayarı uygulandı.")); };
  // Mod açıkken çubukları oynatmak sesi anında değiştirir.
  const slide = (next: number[]) => { setGains(next); if (on && next.some((g) => g !== 0)) void send(device, next).then((bad) => { if (!bad) setLive(next); }); };
  return (
    <>
      <Tabs tabs={TABS.filter(([t]) => t !== "mic" || !!micLabel)} tab={tab} onTab={(t) => setTab(t)} />
      <div key={tab} className="tab-in">
      {tab === "mode" && <><Row label={tx("Ses modu")} help={tx("Seçtiğin mod bütün oyunlarda, filmlerde ve müzikte geçerli olur.")}>
        <Caps label={tx("Ses modu")} disabled={busy} options={MODES.map((x) => ({ value: x.id, label: x.name }))} value={mode} onPick={(id) => void apply([...MODES.find((x) => x.id === id)!.gains])} />
        <p className="mt-2 text-dim">{busy ? tx("Ses modu açılıyor…") : MODES.find((x) => x.id === mode)?.help ?? tx("Şu an kendi ekolayzer ayarın çalışıyor.")}</p>
        {!on && !busy && problem && <p role="status" className="mt-2 max-w-[62ch] text-amber">{tx(problem)}</p>}
        {on && <p className="mt-2 max-w-[62ch] text-dim">{tx("Mod açıkken Windows'un ses listesinde başka bir çıkış seçili ve sessiz görünür, bu normal: ses kulaklığına uygulamanın içinden gelir. Kapatınca eski haline döner.")}</p>}
        {on && flow === "ok" && <p role="status" className="mt-2">{tx("Ses kulaklığına ulaşıyor.")}</p>}{on && flow === "lost" && <p role="status" className="mt-2 max-w-[62ch] text-amber">{tx("Ses alınıyor ama kulaklığın çıkışından geçmiyor. Modu kapatıp yeniden aç.")}</p>}</Row><AutoMode /><AtLogin /></>}
      {tab === "mic" && micLabel && <MicPanel key={plainLabel(micLabel)} label={micLabel} />}
      {tab === "eq" && <Row label={tx("Ekolayzer")} help={tx("Hazır bir ayar seç veya çubukları kendin oynat.")}>
        <Caps label={tx("Hazır ayarlar")} options={PRESETS.map((p) => ({ value: p.name, label: p.name }))} value={preset} onPick={(n) => slide([...PRESETS.find((p) => p.name === n)!.gains])} />
        <div className="mt-3 flex gap-1.5">{BANDS.map((b, i) => <label key={b} className="flex w-12 flex-col items-center gap-2"><output className="text-[13px]">{gains[i]! > 0 ? "+" : ""}{gains[i]}</output>
          <input type="range" min={-EQ_LIMIT} max={EQ_LIMIT} step={1} value={gains[i]} aria-label={`${b} Hz`} className="h-40 w-5" style={{ writingMode: "vertical-lr", direction: "rtl" }} onChange={(e) => slide(gains.map((g, n) => (n === i ? Number(e.target.value) : g)))} /><span className="text-[13px] text-dim">{f(b)}</span></label>)}</div>
        <div className="mt-2 flex gap-3 pb-1"><button type="button" className="cap cap-main" disabled={busy} onClick={() => void apply(gains)}>{tx("Tüm seslere uygula")}</button><button type="button" className="cap" disabled={busy || !on} onClick={() => void apply([...PRESETS[0]!.gains])}>{tx("Ekolayzeri kapat")}</button></div>
        {!on && !busy && problem && <p role="status" className="mt-2 max-w-[62ch] text-amber">{tx(problem)}</p>}
      </Row>}
      {tab === "test" && <AudioTest eq={gains} device={device} />}
    </div>
    </>
  );
}
