import { useLayoutEffect, useRef, useState } from "react";

interface Props<T extends string> {
  tabs: readonly (readonly [id: T, text: string])[];
  tab: T;
  onTab(tab: T): void;
}
interface Line {
  x: number;
  w: number;
}
const SLIDE = "transform .24s cubic-bezier(.3,.9,.3,1), width .24s cubic-bezier(.3,.9,.3,1)";
/** Seçili sekmenin yeri. */
function measure(bar: HTMLElement | null): Line | null {
  const on = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
  return on ? { x: on.offsetLeft, w: on.offsetWidth } : null;
}
/** Seçili sekmenin altındaki çizgi, yeni sekmeye kayarak geçer. */
export function Tabs<T extends string>({ tabs, tab, onTab }: Props<T>) {
  const bar = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<Line | null>(null);
  /** Çizgi ilk karede kaymaz, yerinde belirir. */
  const [ready, setReady] = useState(false);
  const update = (): void => {
    const now = measure(bar.current);
    if (now) setLine((old) => (old?.x === now.x && old.w === now.w ? old : now));
  };
  // Sekme veya sekme sayısı değişince çizgi yeniden ölçülür; yeri değişmediyse ekran yeniden çizilmez.
  useLayoutEffect(update);
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return undefined;
    let live = true;
    const again = (): void => {
      const now = live ? measure(element) : null;
      if (now) setLine(now);
    };
    void document.fonts.ready.then(again);
    const watch = new ResizeObserver(again);
    watch.observe(element);
    const frame = requestAnimationFrame(() => setReady(true));
    return () => {
      live = false;
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div ref={bar} role="tablist" className="relative flex gap-6 border-b border-line">
      {tabs.map(([id, text]) => (
        <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => onTab(id)} className={`tab cursor-pointer pb-2.5 pt-1 ${tab === id ? "text-legend" : "text-dim hover:text-legend"}`}>
          {text}
        </button>
      ))}
      {line && <span aria-hidden="true" className="absolute -bottom-px left-0 h-0.5 bg-teal" style={{ width: line.w, transform: `translateX(${line.x}px)`, transition: ready ? SLIDE : "none" }} />}
    </div>
  );
}
