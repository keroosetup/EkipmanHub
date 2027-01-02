import { useEffect, useState } from "react";
import { MIN_FAN, moves, PLAIN_LIGHT, PORTS, portColors, type Effect, type PortLight } from "../../lights/umbra";
import { retryUmbra, setDemoHub, setFan, setLights, showPort, useUmbra } from "../../lights/umbra-state";
import { toHex } from "../../shared/colors";
import { tx } from "../../shared/i18n";
import { Caps, Demo, Row, type Option } from "../parts/basic";
import { ColorInput, Swatches } from "../parts/LightEditor";
import { Slider } from "../parts/Slider";

const EFFECTS: readonly Option<Effect>[] = [
  { value: "still", label: tx("Sabit renk") },
  { value: "breathe", label: tx("Nefes") },
  { value: "rainbow", label: tx("Gökkuşağı") },
  { value: "cycle", label: tx("Renk geçişi") },
  { value: "chase", label: tx("Koşan ışık") },
  { value: "off", label: tx("Kapalı") },
];
const DIRECTIONS: readonly Option<"on" | "back">[] = [
  { value: "on", label: tx("İleri") },
  { value: "back", label: tx("Geri") },
];
const FAN_PRESETS: readonly Option<number | "board">[] = [
  { value: "board", label: tx("Anakart yönetsin") },
  { value: 40, label: tx("Sessiz") },
  { value: 60, label: tx("Dengeli") },
  { value: 80, label: tx("Hızlı") },
  { value: 100, label: tx("Tam hız") },
];
const all = Array.from({ length: PORTS }, (_, i) => i);
/** Portun fanı: ışıkları gerçekte göründüğü gibi halka olarak çizilir. */
function Ring({ light, leds, ms }: { light: PortLight | undefined; leds: number; ms: number }) {
  const count = Math.min(leds, 24);
  const colors = light && count ? portColors(light, count, ms) : [];
  return (
    <svg viewBox="-50 -50 100 100" className="size-16" aria-hidden="true">
      <circle r="44" fill="none" stroke="var(--color-line)" strokeWidth="3" strokeDasharray={leds ? undefined : "6 6"} />
      <circle r="9" fill="var(--color-line)" />
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * 2 * Math.PI - Math.PI / 2;
        const c = colors[i];
        return <circle key={i} cx={33 * Math.cos(angle)} cy={33 * Math.sin(angle)} r={Math.min(6, 90 / count)} fill={c ? toHex(...c) : "var(--color-line)"} />;
      })}
    </svg>
  );
}
function useClock(on: boolean): number {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    const started = performance.now();
    const timer = setInterval(() => setMs(performance.now() - started), 80);
    return () => clearInterval(timer);
  }, [on]);
  return ms;
}
export function UmbraPanel() {
  const { leds, lights, fan, demo, busy, failed } = useUmbra();
  const [chosen, setChosen] = useState<readonly number[] | null>(null);
  const ms = useClock(!!lights?.some(moves));
  if (!leds) return null;
  const full = all.filter((i) => leds[i]);
  const picked = chosen ?? full;
  const first = lights?.[picked[0] ?? 0] ?? PLAIN_LIGHT;
  const change = (part: Partial<PortLight>): void => {
    const base = lights ?? all.map(() => PLAIN_LIGHT);
    setLights(base.map((l, i) => (picked.includes(i) ? { ...first, ...part } : l)));
  };
  const toggle = (i: number): void => {
    // Hepsi seçiliyken basılan port tek başına seçilir.
    const next = chosen === null ? [i] : picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort((a, b) => a - b);
    setChosen(next.length ? next : null);
  };
  return (
    <section className="mb-10">
      <h2 className="flex items-center gap-3 text-xl font-semibold">
        AsiaHorse Umbra {demo && <Demo />}
        {demo && (
          <button type="button" className="cap text-sm font-normal" onClick={() => setDemoHub(false)}>
            {tx("Örneği kapat")}
          </button>
        )}
      </h2>
      <p className="mt-1 text-dim">{tx("{0} port dolu, {1} ışık", full.length, leds.reduce((a, b) => a + b, 0))}</p>
      {busy && <p className="mt-3 text-dim">{tx("Hub ışık yönetimini uygulamaya veriyor, birkaç saniye sürer…")}</p>}
      {failed && (
        <p className="mt-3 text-red">
          {tx("Hub cevap vermedi. Umbra'nın kendi programı açıksa kapat.")}
          <button type="button" className="cap ml-3 text-legend" onClick={retryUmbra}>
            {tx("Yeniden dene")}
          </button>
        </p>
      )}
      <div role="group" aria-label={tx("Portlar")} className="mt-5 grid grid-cols-5 gap-3">
        {all.map((i) => (
          <button
            key={i}
            type="button"
            disabled={!leds[i]}
            aria-pressed={!!leds[i] && picked.includes(i)}
            onClick={() => toggle(i)}
            className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-left transition-colors disabled:cursor-default disabled:opacity-45 ${leds[i] && picked.includes(i) ? "border-teal bg-tray" : "border-line enabled:hover:bg-tray"}`}
          >
            <Ring light={lights?.[i]} leds={leds[i] ?? 0} ms={ms} />
            <span>
              <b className="block font-semibold">{tx("Port {0}", i + 1)}</b>
              <span className="text-[13px] text-dim">{leds[i] ? tx("{0} ışık", leds[i]) : tx("Boş")}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="cap" aria-pressed={chosen === null} onClick={() => setChosen(null)}>
          {tx("Hepsini seç")}
        </button>
        {chosen?.length === 1 && lights && (
          <button type="button" className="cap" onClick={() => showPort(chosen[0] ?? 0)}>
            {tx("Bu fanı göster")}
          </button>
        )}
        <span className="text-dim">{chosen === null ? tx("Bütün portlar birlikte değişir. Tek fan için portuna bas.") : tx("Birden çok port seçebilirsin.")}</span>
      </div>
      <div className="mt-3">
        <Row label={tx("Efekt")} help={moves(first) ? tx("Uygulama açık kaldığı sürece çalışır.") : undefined}>
          <Caps label={tx("Efekt")} options={EFFECTS} value={lights ? first.effect : null} onPick={(effect) => change({ effect })} />
        </Row>
        {lights && (first.effect === "still" || first.effect === "breathe" || first.effect === "chase") && (
          <Row label={tx("Renk")}>
            <div className="flex flex-wrap items-center gap-3">
              <ColorInput label={tx("Renk")} value={first.color} onDone={(color) => change({ color })} />
              <Swatches value={first.color} onPick={(color) => change({ color })} />
            </div>
          </Row>
        )}
        {lights && first.effect !== "off" && (
          <Row label={tx("Parlaklık")}>
            <Slider label={tx("Parlaklık")} value={first.brightness} min={5} max={100} step={5} unit="%" onCommit={(brightness) => change({ brightness })} />
          </Row>
        )}
        {lights && moves(first) && (
          <Row label={tx("Efekt hızı")}>
            <Slider label={tx("Efekt hızı")} value={first.speed} min={10} max={200} step={10} unit="%" onCommit={(speed) => change({ speed })} />
          </Row>
        )}
        {lights && (first.effect === "rainbow" || first.effect === "chase") && (
          <Row label={tx("Yön")}>
            <Caps label={tx("Yön")} options={DIRECTIONS} value={first.reverse ? "back" : "on"} onPick={(d) => change({ reverse: d === "back" })} />
          </Row>
        )}
        <Row label={tx("Fan hızı")} help={tx("Hub'a bağlı bütün fanlar birlikte değişir. İşlemci fanın da bu hub'daysa düşük hız bilgisayarı ısıtabilir.")}>
          <Caps label={tx("Fan hızı")} options={FAN_PRESETS} value={fan} onPick={setFan} />
          {typeof fan === "number" && <Slider label={tx("Fan hızı, yüzde")} value={fan} min={MIN_FAN} max={100} step={5} unit="%" onCommit={setFan} />}
        </Row>
      </div>
    </section>
  );
}
