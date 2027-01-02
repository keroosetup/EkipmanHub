import { useEffect, useRef, useState, type ReactNode } from "react";
import { COLOR } from "../../shared/colors";
import { pct, tx } from "../../shared/i18n";
import type { Light } from "../../shared/types";
import { isOff } from "../../state/settings/light";
import { saved } from "../../state/storage";
import { Caps, Labelled } from "./basic";
import { Slider } from "./Slider";

/** Hazır renkler ve son kullanılanlar; seçince hemen yazılır. */
const PALETTE = ["#ffffff", "#ff2d2d", "#ff7a00", "#ffd000", "#38d430", "#00e5c0", "#00a2ff", "#2b4dff", "#8a3dff", "#ff3dc8"];
const KEEP = 5;
const SETTLE = 600;
export function Swatches({ value, onPick }: { value: string; onPick(color: string): void }) {
  const [recent, setRecent] = useState(() => saved.lastColors.get());
  const seen = useRef(value.toLowerCase());
  const color = value.toLowerCase();
  // Kullanıcının seçtiği renk biraz durunca "son kullanılanlar"a girer; hazır renkler tekrar yazılmaz.
  useEffect(() => {
    if (color === seen.current || PALETTE.includes(color)) return undefined;
    seen.current = color;
    const timer = setTimeout(() => {
      const next = [color, ...saved.lastColors.get().filter((x) => x !== color)].slice(0, KEEP);
      saved.lastColors.set(next);
      setRecent(next);
    }, SETTLE);
    return () => clearTimeout(timer);
  }, [color]);
  return (
    <div role="group" aria-label={tx("Hazır renkler")} className="flex flex-wrap items-center gap-2">
      {[...PALETTE, ...recent.filter((c) => !PALETTE.includes(c))].map((c) => (
        <button key={c} type="button" title={c} aria-label={c} aria-pressed={c === color} className="swatch" style={{ background: c }} onClick={() => onPick(c)} />
      ))}
    </div>
  );
}

/**
 * Tarayıcının renk penceresi. Sürüklerken onLive, pencere kapanınca bir kez onDone çağrılır
 * (React'in onChange'i her adımda çalışır, bu yüzden tarayıcının kendi "change" olayı dinlenir).
 */
export function ColorInput({ label, value, onLive, onDone }: { label: string; value: string; onLive?(color: string): void; onDone(color: string): void }) {
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(onDone);
  // Pencere açıkken seçilen renk. Tutulmazsa kutu her adımda eski değere döner ve kapanınca eski renk yazılır.
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const element = input.current;
    const finish = (): void => {
      if (element) done.current(element.value);
      setDraft(null);
    };
    element?.addEventListener("change", finish);
    return () => element?.removeEventListener("change", finish);
  }, []);
  return (
    <input
      ref={input}
      type="color"
      aria-label={label}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        onLive?.(e.target.value);
      }}
    />
  );
}
/** Renk penceresi, renk kodu ve hazır renkler bir arada. Kod tamamlanınca kendiliğinden uygulanır; başındaki # yazılmasa da olur. */
export function ColorChoice({ value, onLive, onPick }: { value: string; onLive?(color: string): void; onPick(color: string): void }) {
  const [code, setCode] = useState(value);
  const [coded, setCoded] = useState(value);
  if (coded !== value) {
    setCoded(value);
    setCode(value);
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <ColorInput label={tx("Renk")} value={value} {...(onLive ? { onLive } : {})} onDone={onPick} />
      <input
        className="field w-24"
        value={code}
        maxLength={7}
        spellCheck={false}
        aria-label={tx("Renk kodu")}
        onChange={(e) => {
          const typed = e.target.value.trim();
          setCode(typed);
          const full = typed.startsWith("#") ? typed : `#${typed}`;
          if (COLOR.test(full)) onPick(full.toLowerCase());
        }}
        onBlur={() => setCode(value)}
      />
      <Swatches value={value} onPick={onPick} />
    </div>
  );
}

interface Props {
  light: Light;
  onChange(light: Light): Promise<unknown>;
  /** Klavyede anında gösterilebiliyorsa: sürüklerken çağrılır, kalıcı değildir. */
  onPreview?: ((light: Light) => void) | undefined;
  extra?: ReactNode;
}
const FALLBACK = "#ffffff";
export function LightEditor({ light: real, onChange, onPreview, extra }: Props) {
  // Seçim ekranda hemen değişir; cihazdan okunan değer, bekleyen yazma bitince gösterilir. Hızlı seçimlerde biri diğerini geri almaz.
  const [draft, setDraft] = useState<Light | null>(null);
  const waiting = useRef(0);
  const light = draft ?? real;
  const [code, setCode] = useState(light.color ?? FALLBACK);
  // Renk başka yerden değiştiyse kutudaki kod da değişir.
  const [coded, setCoded] = useState(light.color);
  if (coded !== light.color) {
    setCoded(light.color);
    setCode(light.color ?? FALLBACK);
  }

  const send = (change: Partial<Light>): void => {
    const next = { ...light, ...change };
    setDraft(next);
    waiting.current++;
    void onChange(next).finally(() =>
      setTimeout(() => {
        waiting.current--;
        if (!waiting.current) setDraft(null);
      }, 0),
    );
  };
  const show = (change: Partial<Light>): void => {
    const next = { ...light, ...change };
    setDraft(next);
    onPreview?.(next);
  };
  /** Renk penceresi kapandı: renk gerçekten değiştiyse yazılır, eski renge dönüldüyse ekran cihazın durumuna döner. */
  const finishColor = (field: "color" | "color2", color: string): void => {
    if (color.toLowerCase() !== real[field]?.toLowerCase()) send({ [field]: color });
    else if (!waiting.current) setDraft(null);
  };

  const mode = light.mode ?? "";
  const has = (modes: readonly string[] | undefined): boolean => !modes || modes.includes(mode);
  const color = light.color != null && has(light.colorModes) ? light.color : null;
  const color2 = light.dualColorModes?.includes(mode) ? (light.color2 ?? "#000000") : null;
  const brightness = light.brightness != null && has(light.brightnessModes) ? light.brightness : null;
  const { speedMax } = light;
  const valid = COLOR.test(code);
  const writeCode = (): void => {
    if (valid) send({ color: code });
  };
  const toSpeed = (percent: number): number => Math.round((percent / 100) * (speedMax ?? 0));
  return (
    <div className="flex w-full flex-col gap-4">
      <Caps label={tx("Işık modu")} options={light.modes.map((m) => ({ value: m, label: tx(m) }))} value={light.mode} onPick={(next) => send({ mode: next })} />
      {!isOff(light.mode) && (
        <>
          {color !== null && (
            <>
              <div className="flex items-center gap-3">
                <span className="w-20 text-dim">{tx("Renk")}</span>
                <ColorInput
                  label={tx("Renk")}
                  value={valid ? code : color}
                  onLive={(c) => {
                    setCode(c);
                    show({ color: c });
                  }}
                  onDone={(c) => finishColor("color", c)}
                />
                <input
                  className="field w-24"
                  value={code}
                  maxLength={7}
                  aria-label={tx("Renk kodu")}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") writeCode();
                  }}
                />
                <button type="button" className="cap" disabled={!valid || code.toLowerCase() === color.toLowerCase()} onClick={writeCode}>
                  {tx("Rengi yaz")}
                </button>
              </div>
              <Labelled label={tx("Hazır")} top>
                <Swatches
                  value={color}
                  onPick={(c) => {
                    setCode(c);
                    send({ color: c });
                  }}
                />
              </Labelled>
            </>
          )}
          {color2 !== null && (
            <Labelled label={tx("İkinci renk")} top>
              <ColorInput label={tx("İkinci renk")} value={color2} onLive={(c) => show({ color2: c })} onDone={(c) => finishColor("color2", c)} />
              <Swatches value={color2} onPick={(c) => send({ color2: c })} />
            </Labelled>
          )}
          {brightness !== null && (
            <Labelled label={tx("Parlaklık")}>
              {light.brightnessLevels ? (
                <Caps label={tx("Parlaklık")} options={light.brightnessLevels.map((n) => ({ value: n, label: pct(n) }))} value={brightness} onPick={(n) => send({ brightness: n })} />
              ) : (
                <Slider label={tx("Parlaklık")} value={brightness} min={0} max={100} step={1} unit="%" onLive={onPreview && ((n) => onPreview({ ...light, brightness: n }))} onCommit={(n) => send({ brightness: n })} />
              )}
            </Labelled>
          )}
          {speedMax && has(light.speedModes) ? (
            <Labelled label={tx("Hız")}>
              <Slider
                label={tx("Efekt hızı")}
                value={Math.round(((light.speed ?? 0) / speedMax) * 100)}
                min={0}
                max={100}
                step={1}
                unit="%"
                onLive={onPreview && ((n) => onPreview({ ...light, speed: toSpeed(n) }))}
                onCommit={(n) => send({ speed: toSpeed(n) })}
              />
            </Labelled>
          ) : null}
          {light.speeds && has(light.speedModes) && (
            <Labelled label={tx("Hız")}>
              <Caps label={tx("Efekt hızı")} options={light.speeds.map((n) => ({ value: n, label: String(n) }))} value={light.speed} onPick={(n) => send({ speed: n })} />
            </Labelled>
          )}
          {extra}
        </>
      )}
    </div>
  );
}
