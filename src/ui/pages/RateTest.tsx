import { useEffect, useRef, useState } from "react";
import { tx } from "../../shared/i18n";
import { nearestRate, RateCounter, RATES } from "../../tools/measure";
import { Big } from "../parts/basic";

const HISTORY = 120;
const EVERY = 100;
const HEADROOM = 1.15;
/** Son 12 saniyenin çizgisi; üst sınır ölçülen değere uyan ilk hızdır. */
function draw(canvas: HTMLCanvasElement, history: readonly number[]): void {
  const scale = devicePixelRatio;
  const w = Math.round(canvas.clientWidth * scale);
  const h = Math.round(canvas.clientHeight * scale);
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (!g) return;
  const highest = Math.max(250, ...history);
  const top = RATES.find((rate) => rate * 1.1 >= highest) ?? RATES[RATES.length - 1] ?? 8000;
  const theme = getComputedStyle(canvas);
  const ink = (name: string): string => theme.getPropertyValue(`--color-${name}`).trim();
  g.font = `${12 * scale}px "Archivo Variable"`;
  g.fillStyle = ink("dim");
  g.strokeStyle = ink("line");
  for (const part of [0.5, 1]) {
    const y = h - (h * part) / HEADROOM;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
    g.fillText(`${top * part} Hz`, 6 * scale, y - 5 * scale);
  }
  g.strokeStyle = ink("teal");
  g.lineWidth = 2 * scale;
  g.beginPath();
  for (const [i, hz] of history.entries()) {
    const x = (i / (HISTORY - 1)) * w;
    const y = h - (hz / top) * (h / HEADROOM);
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.stroke();
}
/** Kilitliyken Windows'un ham girişi okunur: her mouse raporu ayrı gelir, imleç hızı ve ekran yenilemesi karışmaz. */
async function lockPointer(element: HTMLElement): Promise<boolean> {
  const lock = element.requestPointerLock.bind(element) as (options?: { unadjustedMovement: boolean }) => Promise<void>;
  try {
    await lock({ unadjustedMovement: true });
    return true;
  } catch {
    return lock().then(
      () => true,
      () => false,
    );
  }
}
/** Mouse'un saniyede kaç rapor gönderdiğini ölçer. */
export function RateTest() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const counter = useRef(new RateCounter());
  const history = useRef<number[]>([]);
  /** İmleç kilitlenemediyse kutunun içindeki hareket sayılır. */
  const free = useRef(false);
  const [on, setOn] = useState(false);
  const [now, setNow] = useState(0);
  const [best, setBest] = useState(0);
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const isLocked = (): boolean => document.pointerLockElement === element;
    const onLock = (): void => {
      free.current = false;
      setOn(isLocked());
    };
    const onMove = (e: Event): void => {
      if (free.current || isLocked()) counter.current.add(performance.now(), (e as PointerEvent).getCoalescedEvents?.().length || 1);
    };
    document.addEventListener("pointerlockchange", onLock);
    element.addEventListener("pointerrawupdate", onMove);
    const timer = setInterval(() => {
      const hz = counter.current.now(performance.now());
      setNow(hz);
      setBest(counter.current.best);
      history.current = [...history.current, hz].slice(-HISTORY);
      if (canvas.current) draw(canvas.current, history.current);
    }, EVERY);
    return () => {
      clearInterval(timer);
      document.removeEventListener("pointerlockchange", onLock);
      element.removeEventListener("pointerrawupdate", onMove);
      if (isLocked()) document.exitPointerLock();
    };
  }, []);
  const start = async (): Promise<void> => {
    const element = box.current;
    if (!element) return;
    counter.current = new RateCounter();
    history.current = [];
    setBest(0);
    if (await lockPointer(element)) return;
    free.current = true;
    setOn(true);
  };
  const toggle = (): void => {
    if (!on) void start();
    else if (free.current) {
      free.current = false;
      setOn(false);
    } else document.exitPointerLock();
  };
  const hint = on ? tx("Mouse'u hızlı ve kesintisiz daireler çizerek oynat. Bitirmek için tıkla.") : best ? tx("Yeniden ölçmek için tıkla") : tx("Ölçümü başlatmak için tıkla");
  return (
    <>
      <div className="mb-4 flex items-end gap-12">
        <Big label={tx("Şu an")} value={`${now} Hz`} />
        <Big label={tx("En yüksek")} value={`${best} Hz`} />
        {best > 0 && <Big label={tx("Mouse'un ayarı")} value={`${nearestRate(best)} Hz`} />}
      </div>
      <div
        ref={box}
        role="button"
        tabIndex={0}
        aria-label={hint}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          toggle();
        }}
        className="relative h-72 cursor-pointer rounded-lg bg-tray"
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        <p className="pointer-events-none absolute inset-x-0 top-4 text-center text-lg">{hint}</p>
      </div>
      <p className="mt-3 max-w-[75ch] text-dim">{tx("En doğru sonuç için arka plandaki oyunları kapat ve mouse'u durdurmadan oynat.")}</p>
    </>
  );
}
