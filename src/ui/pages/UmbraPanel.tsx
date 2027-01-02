import { Activity, AudioWaveform, BrickWall, CircleDot, Disc3, Flame, Gauge, HeartPulse, Lightbulb, LoaderPinwheel, Palette, Power, Rainbow, Route, ScanLine, Sparkles, Wind, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { colored, directed, MIN_FAN, moves, planColors, planMoves, PLAIN_LIGHT, PORTS, type Effect, type Mode, type PortLight } from "../../lights/umbra";
import { retryUmbra, setDemoHub, setFan, setLight, setLightsOn, showPort, useUmbra } from "../../lights/umbra-state";
import { toHex, type Rgb } from "../../shared/colors";
import { tx } from "../../shared/i18n";
import { Caps, Demo, type Option } from "../parts/basic";
import { ColorChoice } from "../parts/LightEditor";
import { Slider } from "../parts/Slider";
import { Tabs } from "../parts/Tabs";

const TILES: readonly { effect: Effect; label: string; icon: LucideIcon }[] = [
  { effect: "still", label: tx("Sabit renk"), icon: CircleDot },
  { effect: "rainbow", label: tx("Gökkuşağı"), icon: Rainbow },
  { effect: "gradient", label: tx("Yumuşak geçiş"), icon: AudioWaveform },
  { effect: "breathe", label: tx("Nefes"), icon: Wind },
  { effect: "breatheRainbow", label: tx("Renkli nefes"), icon: Sparkles },
  { effect: "cycle", label: tx("Renk geçişi"), icon: Palette },
  { effect: "chase", label: tx("Koşan ışık"), icon: LoaderPinwheel },
  { effect: "runway", label: tx("Pist"), icon: Route },
  { effect: "tile", label: tx("Dolup boşalma"), icon: Activity },
  { effect: "fade", label: tx("Kıvılcım"), icon: Flame },
  { effect: "scan", label: tx("Tarama"), icon: ScanLine },
  { effect: "brick", label: tx("Tuğla"), icon: BrickWall },
  { effect: "disco", label: tx("Disko"), icon: Disc3 },
  { effect: "pulse", label: tx("Kalp atışı"), icon: HeartPulse },
  { effect: "flash", label: tx("Flaş"), icon: Zap },
];
const OFF_TILE = { effect: "off", label: tx("Kapalı"), icon: Power } as const;
type Tab = Mode | "fan";
const TABS: readonly (readonly [Tab, string])[] = [
  ["sync", tx("Hepsi aynı")],
  ["ports", tx("Tek tek")],
  ["merge", tx("Tek şerit")],
  ["fan", tx("Fan hızı")],
];
const ABOUT: Record<Mode, string> = {
  sync: tx("Bütün fanlar aynı ışığı gösterir."),
  ports: tx("Her porta ayrı ışık ver. Birden çok port seçebilirsin."),
  merge: tx("Işık bir fandan ötekine akar: bütün fanlar tek bir uzun şerit gibi çalışır."),
};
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
const RING = 24;
/** Portun fanı: ışıkları gerçekte göründüğü gibi halka olarak çizilir. */
function Ring({ colors, leds }: { colors: readonly Rgb[] | undefined; leds: number }) {
  const count = Math.min(leds, RING);
  return (
    <svg viewBox="-50 -50 100 100" className="size-14 shrink-0" aria-hidden="true">
      <circle r="44" fill="none" stroke="var(--color-line)" strokeWidth="3" strokeDasharray={leds ? undefined : "6 6"} />
      <circle r="9" fill="var(--color-line)" />
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * 2 * Math.PI - Math.PI / 2;
        const c = colors?.[i];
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
function Box({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line p-4">
      <h3 className="mb-3 font-semibold">{label}</h3>
      {children}
    </section>
  );
}
function FanSpeed({ fan }: { fan: number | "board" | undefined }) {
  return (
    <div className="mt-6 max-w-[620px]">
      <Box label={tx("Bütün fanların hızı")}>
        <p className="mb-4 flex items-center gap-3 text-4xl font-semibold">
          <Gauge size={34} aria-hidden="true" />
          {typeof fan === "number" ? `%${fan}` : fan === "board" ? tx("Anakart yönetiyor") : tx("Seçilmedi")}
        </p>
        <Caps label={tx("Fan hızı")} options={FAN_PRESETS} value={fan} onPick={setFan} />
        {typeof fan === "number" && (
          <div className="mt-4">
            <Slider label={tx("Fan hızı, yüzde")} value={fan} min={MIN_FAN} max={100} step={5} unit="%" onCommit={setFan} />
          </div>
        )}
        <p className="mt-4 text-[13px] text-dim">{tx("Hub'a bağlı bütün fanlar birlikte değişir. İşlemci fanın da bu hub'daysa düşük hız bilgisayarı ısıtabilir.")}</p>
      </Box>
    </div>
  );
}
export function UmbraPanel() {
  const state = useUmbra();
  const { leds, on, mode, fan, demo, busy, failed } = state;
  const [tab, setTab] = useState<Tab>(mode ?? "sync");
  const [chosen, setChosen] = useState<readonly number[] | null>(null);
  const ms = useClock(planMoves(state));
  if (!leds) return null;
  const full = all.filter((i) => leds[i]);
  const picked = chosen ?? full;
  const light: PortLight = tab === "fan" ? PLAIN_LIGHT : tab === "ports" ? (state.ports[picked[0] ?? 0] ?? PLAIN_LIGHT) : state[tab];
  // Başka bir sekmenin ışığı çalışıyorsa burada seçili efekt gösterilmez.
  const active = on && tab === mode;
  const change = (part: Partial<PortLight>): void => {
    if (tab !== "fan") setLight(tab, { ...light, ...part }, picked);
  };
  const toggle = (i: number): void => {
    // Hepsi seçiliyken basılan port tek başına seçilir.
    const next = chosen === null ? [i] : picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort((a, b) => a - b);
    setChosen(next.length ? next : null);
  };
  const shown = mode ? planColors(state, leds.map((n) => Math.min(n, RING)), ms) : null;
  return (
    <section className="mb-10">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-xl font-semibold">AsiaHorse Umbra</h2>
        {demo && <Demo />}
        <span className="text-dim">{tx("{0} port dolu, {1} ışık", full.length, leds.reduce((a, b) => a + b, 0))}</span>
        {demo && (
          <button type="button" className="cap" onClick={() => setDemoHub(false)}>
            {tx("Örneği kapat")}
          </button>
        )}
        <button type="button" className="cap ml-auto flex items-center gap-2" aria-pressed={on && mode !== null} onClick={() => setLightsOn(!(on && mode !== null))}>
          <Lightbulb size={17} aria-hidden="true" />
          {on && mode !== null ? tx("Işıklar açık") : mode === null ? tx("Işıkları aç") : tx("Işıklar kapalı")}
        </button>
      </div>
      {busy && <p className="mt-3 text-dim">{tx("Hub ışık yönetimini uygulamaya veriyor, birkaç saniye sürer…")}</p>}
      {failed && (
        <p className="mt-3 text-red">
          {tx("Hub cevap vermedi. Umbra'nın kendi programı açıksa kapat.")}
          <button type="button" className="cap ml-3 text-legend" onClick={retryUmbra}>
            {tx("Yeniden dene")}
          </button>
        </p>
      )}
      <div className="mt-5">
        <Tabs tabs={TABS} tab={tab} onTab={(id) => setTab(TABS.find(([x]) => x === id)?.[0] ?? "sync")} />
      </div>
      {tab === "fan" ? (
        <FanSpeed fan={fan} />
      ) : (
        <>
          <p className="mt-4 text-dim">{ABOUT[tab]}</p>
          {tab === "ports" && (
            <>
              <div role="group" aria-label={tx("Portlar")} className="mt-4 grid grid-cols-5 gap-3">
                {all.map((i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={!leds[i]}
                    aria-pressed={!!leds[i] && picked.includes(i)}
                    onClick={() => toggle(i)}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-left transition-colors disabled:cursor-default disabled:opacity-45 ${leds[i] && picked.includes(i) ? "border-teal bg-tray" : "border-line enabled:hover:bg-tray"}`}
                  >
                    <Ring colors={shown?.[i]} leds={leds[i] ?? 0} />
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
                {chosen?.length === 1 && mode && (
                  <button type="button" className="cap" onClick={() => showPort(chosen[0] ?? 0)}>
                    {tx("Bu fanı göster")}
                  </button>
                )}
              </div>
            </>
          )}
          <div className="mt-5 grid grid-cols-[1fr_320px] items-start gap-8">
            <div role="group" aria-label={tx("Efekt")} className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-3">
              {(tab === "ports" ? [...TILES, OFF_TILE] : TILES).map(({ effect, label, icon: Icon }) => {
                const selected = active && light.effect === effect;
                return (
                  <button
                    key={effect}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => change({ effect })}
                    className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border px-2 py-4 transition-colors ${selected ? "border-teal bg-tray text-legend" : "border-line text-dim hover:bg-tray hover:text-legend"}`}
                  >
                    <Icon size={30} strokeWidth={1.6} aria-hidden="true" {...(selected && colored(effect) ? { color: light.color } : {})} />
                    <span className="text-center text-[13px]">{label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-4">
              {!active ? (
                <p className="rounded-lg border border-line p-4 text-dim">{tx("Başlamak için bir efekt seç.")}</p>
              ) : (
                <>
                  {colored(light.effect) && (
                    <Box label={tx("Renk")}>
                      <ColorChoice value={light.color} onLive={(color) => change({ color })} onPick={(color) => change({ color })} />
                    </Box>
                  )}
                  {light.effect !== "off" && (
                    <Box label={tx("Parlaklık")}>
                      <Slider label={tx("Parlaklık")} value={light.brightness} min={1} max={100} step={1} unit="%" onCommit={(brightness) => change({ brightness })} />
                    </Box>
                  )}
                  {moves(light) && (
                    <Box label={tx("Efekt hızı")}>
                      <Slider label={tx("Efekt hızı")} value={light.speed} min={10} max={200} step={10} unit="%" onCommit={(speed) => change({ speed })} />
                      <p className="mt-3 text-[13px] text-dim">{tx("Uygulama açık kaldığı sürece çalışır.")}</p>
                    </Box>
                  )}
                  {directed(light.effect) && (
                    <Box label={tx("Yön")}>
                      <Caps label={tx("Yön")} options={DIRECTIONS} value={light.reverse ? "back" : "on"} onPick={(d) => change({ reverse: d === "back" })} />
                    </Box>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
