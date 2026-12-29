import { useLayoutEffect, useRef, useState } from "react";
import { dec, pct } from "../../shared/i18n";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  digits?: number;
  /** Bırakınca bir kez çağrılır. İş bitince çubuk, cihazda gerçekte olan değere döner. */
  onCommit(value: number): unknown;
  /** Sürüklerken her adımda çağrılır. */
  onLive?: ((value: number) => void) | undefined;
}
/** Sürüklerken cihaza yazmaz; bırakınca bir kez yazar. */
export function Slider({ label, value, min, max, step, unit, digits = 0, onCommit, onLive }: Props) {
  const [shown, setShown] = useState(value);
  // Cihazdan yeni değer geldiyse çubuk ona gider.
  const [known, setKnown] = useState(value);
  if (known !== value) {
    setKnown(value);
    setShown(value);
  }
  const real = useRef(value);
  useLayoutEffect(() => {
    real.current = value;
  }, [value]);
  const sent = useRef<{ from: number; to: number } | null>(null);
  // Bırakınca ve kutudan çıkınca çağrılır; aynı değer cihaza ikinci kez yazılmaz.
  const commit = (): void => {
    const to = Number(shown.toFixed(digits));
    if (to === value || (sent.current?.to === to && sent.current.from === value)) return;
    const job = { from: value, to };
    sent.current = job;
    void Promise.resolve(onCommit(to)).finally(() =>
      setTimeout(() => {
        if (sent.current !== job) return;
        sent.current = null;
        setShown(real.current);
      }, 0),
    );
  };
  const text = shown.toFixed(digits);
  return (
    <div className="flex w-full max-w-md items-center gap-4">
      <input
        type="range"
        aria-label={label}
        className="min-w-0 flex-1"
        min={min}
        max={max}
        step={step}
        value={shown}
        onChange={(e) => {
          const next = Number(e.target.value);
          setShown(next);
          onLive?.(next);
        }}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <output className="w-16 text-right">{unit === "%" ? pct(text) : `${dec(text)} ${unit}`}</output>
    </div>
  );
}
