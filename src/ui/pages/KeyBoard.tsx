import { useEffect, useRef } from "react";
import { tx } from "../../shared/i18n";
import { keyId, keyLabel, keyWidth } from "../../shared/keys";
import type { KeySetting } from "../../shared/types";
import { mm } from "../text";

interface Props {
  matrix: number[][];
  keys: Readonly<Record<string, KeySetting>>;
  picked: ReadonlySet<string>;
  setPicked(picked: ReadonlySet<string>): void;
  /** Mesafe yerine tuşun rengi gösterilir. */
  colors: boolean;
}
/** Klavyenin tuş dizilişi. Tuşlar tıklanarak ya da sürüklenerek seçilir. */
export function KeyBoard({ matrix, keys, picked, setPicked, colors }: Props) {
  /** Sürükleme: ilk dokunulan tuş seçiliyse seçim kaldırılır, değilse eklenir. */
  const drag = useRef<{ add: boolean; set: Set<string> } | null>(null);
  useEffect(() => {
    const end = (): void => {
      drag.current = null;
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, []);
  const touch = (id: string): void => {
    const now = drag.current;
    if (!now) return;
    if (now.add) now.set.add(id);
    else now.set.delete(id);
    setPicked(new Set(now.set));
  };
  const toggle = (id: string): void => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  return (
    <div className="max-w-[920px] rounded-lg bg-tray p-3" role="group" aria-label={tx("Klavye haritası")}>
      {matrix.map((row, r) => (
        <div key={r} className="mb-1.5 flex gap-1.5 last:mb-0.5">
          {row.map((code, c) => {
            if (!code) return null;
            const id = keyId(r, c);
            const setting = keys[id];
            const width = keyWidth(code);
            const details = setting ? `, ${mm(setting.travel)} mm${setting.rt.enabled ? tx(", rapid trigger açık") : ""}` : "";
            return (
              <button
                key={id}
                type="button"
                className="key"
                style={{ flex: `${width} ${width} 0` }}
                aria-pressed={picked.has(id)}
                aria-label={`${keyLabel(code)}${details}`}
                onPointerDown={(e) => {
                  // Parmak veya imleç öteki tuşlara geçince onlar da olay alsın.
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                  drag.current = { add: !picked.has(id), set: new Set(picked) };
                  touch(id);
                }}
                onPointerEnter={() => touch(id)}
                onKeyDown={(e) => {
                  if (e.key !== " " && e.key !== "Enter") return;
                  e.preventDefault();
                  toggle(id);
                }}
              >
                <span className="truncate">{keyLabel(code)}</span>
                {setting && (colors ? <span className="h-1.5 w-full rounded-full" style={{ background: setting.color ?? "transparent" }} /> : <Travel setting={setting} />)}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
const Travel = ({ setting }: { setting: KeySetting }) => (
  <small className="flex w-full justify-between">
    <span>{mm(setting.travel)}</span>
    {setting.rt.enabled && (
      <b className="text-teal" title={tx("Rapid trigger açık")}>
        {tx("RT")}
      </b>
    )}
  </small>
);
