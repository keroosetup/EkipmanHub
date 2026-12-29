import { useRef, useState } from "react";
import { tx } from "../../shared/i18n";
import { BounceDetector, DOUBLE_CLICK_MS } from "../../tools/measure";
import { Big } from "../parts/basic";

const NAMES = [tx("Sol"), tx("Tekerlek"), tx("Sağ"), tx("Geri"), tx("İleri")];
const ZERO = NAMES.map(() => 0);
const KEEP = 50;
const SHOW = 8;
interface Bounce {
  button: string;
  ms: number;
}
/** Tek basışta iki tık gönderen (yıpranmış) mouse tuşlarını bulur. */
export function ClickTest() {
  const [counts, setCounts] = useState<readonly number[]>(ZERO);
  const [bad, setBad] = useState<readonly Bounce[]>([]);
  const detector = useRef(new BounceDetector(DOUBLE_CLICK_MS));
  const reset = (): void => {
    detector.current = new BounceDetector(DOUBLE_CLICK_MS);
    setCounts(ZERO);
    setBad([]);
  };
  return (
    <>
      <button
        type="button"
        className="grid h-56 w-full cursor-pointer place-items-center rounded-lg bg-tray text-lg active:bg-cap"
        onContextMenu={(e) => e.preventDefault()}
        onMouseDown={(e) => {
          e.preventDefault();
          const ms = detector.current.down(e.button, e.timeStamp);
          setCounts((list) => list.map((n, i) => (i === e.button ? n + 1 : n)));
          const button = NAMES[e.button];
          if (ms != null && button) setBad((list) => [{ button, ms }, ...list].slice(0, KEEP));
        }}
        onMouseUp={(e) => {
          e.preventDefault();
          detector.current.release(e.button, e.timeStamp);
        }}
      >
        {tx("Bu alana her tuşla tek tek tıkla")}
      </button>
      <div className="my-5 flex gap-10">
        {NAMES.map((name, i) => (
          <Big key={name} label={name} value={String(counts[i] ?? 0)} />
        ))}
        <button type="button" className="cap self-end" onClick={reset}>
          {tx("Sıfırla")}
        </button>
      </div>
      {bad.length ? (
        <>
          <p className="text-red">{tx("{0} şüpheli çift tıklama. Tek bastığın halde sayı ikişer artıyorsa switch yıpranmış olabilir, debounce süresini artırmayı dene.", bad.length)}</p>
          <p className="mt-1 text-dim">
            {bad
              .slice(0, SHOW)
              .map((x) => `${x.button} ${x.ms.toFixed(0)} ms`)
              .join(", ")}
          </p>
        </>
      ) : (
        <p className="text-dim">{tx("Şüpheli çift tıklama yok. {0} ms'den kısa aralıklar burada görünür.", DOUBLE_CLICK_MS)}</p>
      )}
    </>
  );
}
