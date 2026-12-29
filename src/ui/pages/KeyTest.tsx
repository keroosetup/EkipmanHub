import { useEffect, useRef, useState } from "react";
import { tx } from "../../shared/i18n";
import { realDevices } from "../../state/devices";
import { getHub } from "../../state/hub";
import { shownName } from "../../state/names";
import { BounceDetector, CHATTER_MS } from "../../tools/measure";
import { guessLayout, keyCodes, TEST_LAYOUTS, type TestCell, type TestKey } from "../../tools/test-layouts";
import { Big, Caps } from "../parts/basic";

type Codes = ReadonlySet<string>;
const NONE: Codes = new Set();
const KEEP = 50;
const SHOW_BAD = 10;
/** Bu kadar veya daha az tuş kaldıysa adları yazılır. */
const SHOW_LEFT = 12;
const WIDE = ["87", "98", "104"];
const keyText = (code: string): string => code.replace(/^(Key|Digit)/, "");
const isKey = (cell: TestCell): cell is TestKey => typeof cell !== "number";
/** Takılı klavyenin adından en yakın düzen. */
function firstLayout(): string {
  const s = getHub();
  const keyboard = realDevices(s).find((d) => d.category === "keyboard" && d.brandId);
  return guessLayout(keyboard ? shownName(keyboard, s) : "");
}
interface KeyLog {
  held: Codes;
  seen: Codes;
  bad: readonly string[];
  /** Aynı anda basılı en çok tuş. */
  most: number;
  reset(): void;
}
/** Basılan bütün tuşları sayar. Açık bir menü veya pencere varken karışmaz: orada yazı yazılabilir. */
function useKeyLog(): KeyLog {
  const [held, setHeld] = useState<Codes>(NONE);
  const [seen, setSeen] = useState<Codes>(NONE);
  const [bad, setBad] = useState<readonly string[]>([]);
  const [most, setMost] = useState(0);
  const detector = useRef(new BounceDetector(CHATTER_MS));
  useEffect(() => {
    const down = new Set<string>();
    const mark = (code: string): void => setSeen((s) => (s.has(code) ? s : new Set(s).add(code)));
    const clear = (): void => {
      down.clear();
      setHeld(NONE);
    };
    const onDown = (e: KeyboardEvent): void => {
      if (getHub().overlays) return;
      e.preventDefault();
      if (!e.code || e.repeat || down.has(e.code)) return;
      const ms = detector.current.down(e.code, e.timeStamp);
      if (ms != null) setBad((list) => [`${keyText(e.code)} ${ms.toFixed(0)} ms`, ...list].slice(0, KEEP));
      down.add(e.code);
      setHeld(new Set(down));
      mark(e.code);
      setMost((n) => Math.max(n, down.size));
    };
    const onUp = (e: KeyboardEvent): void => {
      if (getHub().overlays) {
        clear();
        return;
      }
      e.preventDefault();
      down.delete(e.code);
      detector.current.release(e.code, e.timeStamp);
      setHeld(new Set(down));
      // Windows, PrtSc için yalnızca bırakma bildirir.
      if (e.code === "PrintScreen") mark(e.code);
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", clear);
    };
  }, []);
  const reset = (): void => {
    setSeen(NONE);
    setBad([]);
    setMost(0);
  };
  return { held, seen, bad, most, reset };
}
/** Odak düğmede kalırsa boşluk ve Enter o düğmeye yeniden basardı. */
const dropFocus = (): void => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};
export function KeyTest() {
  const { held, seen, bad, most, reset } = useKeyLog();
  const [size, setSize] = useState(firstLayout);
  /** Klavyede olmayan, kullanıcının sayılmasın dediği tuşlar. */
  const [skip, setSkip] = useState<Codes>(NONE);
  const layout = TEST_LAYOUTS.find((x) => x.id === size) ?? TEST_LAYOUTS[0];
  if (!layout) return null;
  const codes = keyCodes(layout);
  const counted = codes.filter((code) => !skip.has(code));
  const done = counted.filter((code) => seen.has(code)).length;
  const left = layout.rows.flat().filter((cell): cell is TestKey => isKey(cell) && !!cell.code && !skip.has(cell.code) && !seen.has(cell.code));
  const others = [...seen].filter((code) => !codes.includes(code));
  const toggleSkip = (code: string): void => {
    const next = new Set(skip);
    if (!next.delete(code)) next.add(code);
    setSkip(next);
  };
  return (
    <>
      <Caps
        label={tx("Klavye boyutu")}
        options={TEST_LAYOUTS.map((x) => ({ value: x.id, label: x.label }))}
        value={size}
        onPick={(id) => {
          setSize(id);
          setSkip(NONE);
          dropFocus();
        }}
      />
      <div className={`mt-4 rounded-lg bg-tray p-3 ${WIDE.includes(size) ? "" : "max-w-[920px]"}`}>
        {layout.rows.map((row, r) => (
          <div key={r} className="mb-1.5 flex gap-1">
            {row.map((cell, i) =>
              isKey(cell) ? (
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  className="key !h-11 !px-1.5 !text-[12px]"
                  disabled={!cell.code}
                  aria-pressed={held.has(cell.code)}
                  style={{ flex: `${cell.width} ${cell.width} 0`, opacity: !cell.code || skip.has(cell.code) ? 0.35 : 1 }}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    toggleSkip(cell.code);
                  }}
                >
                  <span className="truncate">{cell.label}</span>
                  {seen.has(cell.code) && <span className="h-1 w-full rounded-full bg-teal" />}
                </button>
              ) : (
                <span key={i} style={{ flex: `${cell} ${cell} 0` }} />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="my-5 flex gap-12">
        <Big label={tx("Çalışan tuş")} value={`${done} / ${counted.length}`} />
        <Big label={tx("Aynı anda en çok")} value={String(most)} />
        <Big label={tx("Sıçrama (chatter)")} value={String(bad.length)} />
        <button
          type="button"
          className="cap self-end"
          onClick={() => {
            dropFocus();
            reset();
          }}
        >
          {tx("Sıfırla")}
        </button>
      </div>
      {done === counted.length ? (
        <p className={bad.length ? "text-red" : "text-teal"}>{bad.length ? tx("Tüm tuşlar çalışıyor ama sıçrama yapan tuş var.") : tx("Tüm tuşlar sorunsuz çalışıyor.")}</p>
      ) : (
        left.length <= SHOW_LEFT && <p>{tx("Kalan tuşlar: {0}", left.map((k) => k.label).join(", "))}</p>
      )}
      {bad.length > 0 && <p className="text-red">{bad.slice(0, SHOW_BAD).join(", ")}</p>}
      {others.length > 0 && <p className="text-dim">{tx("Bu boyutta olmayan ama basılan tuşlar: {0}", others.map(keyText).join(", "))}</p>}
      <p className="mt-2 max-w-[75ch] text-dim">{tx("Her tuşa bir kez bas. Klavyende olmayan bir tuş görünüyorsa üstüne tıkla, sayılmaz. Fn tuşu bilgisayara bildirilmez.")}</p>
    </>
  );
}
